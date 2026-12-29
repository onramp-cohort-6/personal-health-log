import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryDayResponse,
  EntryListResponse,
  SymptomListResponse,
} from '@repo/contracts';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';

describe('Diary reads (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let rana: { Cookie: string; 'X-Clinic-Id': string };

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  it('reads entries, one day, and the symptom names', async () => {
    const list = await http().get('/entries').set(rana).expect(200);
    const entries = (list.body as EntryListResponse).entries;
    expect(entries.length).toBeGreaterThan(0);
    expect(typeof entries[0]!.localDate).toBe('string');
    expect(entries[0]!.timeZone).toBe(ZONE);
    expect(Array.isArray(entries[0]!.symptoms)).toBe(true);

    const day = entries[0]!.localDate;
    const oneDay = await http()
      .get(`/diary/days/${day}`)
      .query({ timeZone: ZONE })
      .set(rana)
      .expect(200);
    expect((oneDay.body as DiaryDayResponse).date).toBe(day);
    expect(
      (oneDay.body as DiaryDayResponse).entries.every(
        (entry) => entry.localDate === day,
      ),
    ).toBe(true);

    const symptoms = await http().get('/symptoms').set(rana).expect(200);
    expect(
      (symptoms.body as SymptomListResponse).symptoms.some(
        (row) => row.name === 'Headache' && row.library,
      ),
    ).toBe(true);
  });

  it('refuses a day without a time zone', async () => {
    await http().get('/diary/days/2026-12-20').set(rana).expect(400);
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    const headers = {
      Cookie: await cookieFor(app, email),
      'X-Clinic-Id': clinics.cedar!,
    };
    await http().get('/entries').set(headers).expect(403);
    await http().get('/symptoms').set(headers).expect(403);
    await http()
      .get('/diary/days/2026-12-20')
      .query({ timeZone: ZONE })
      .set(headers)
      .expect(403);
  });

  it("hides another patient's entries", async () => {
    const maya = await prisma.entry.findFirstOrThrow({
      where: { patient: { user: { email: 'maya@example.test' } } },
    });
    const list = await http().get('/entries').set(rana).expect(200);
    expect(
      (list.body as EntryListResponse).entries.map((entry) => entry.id),
    ).not.toContain(maya.id);
  });
});

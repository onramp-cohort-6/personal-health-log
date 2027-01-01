import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryCalendarResponse,
  EntryResponse,
  SleepResponse,
} from '@repo/contracts';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';

describe('Diary calendar (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let rana: { Cookie: string; 'X-Clinic-Id': string };
  let maya: { Cookie: string; 'X-Clinic-Id': string };
  const createdEntries: {
    id: string;
    headers: { Cookie: string; 'X-Clinic-Id': string };
  }[] = [];
  const createdSleep: string[] = [];

  const http = () => request(app.getHttpServer());
  const calendar = (month: string, headers = rana) =>
    http().get('/diary/calendar').query({ month }).set(headers);
  const add = async (
    headers: { Cookie: string; 'X-Clinic-Id': string },
    localDate: string,
    note: string,
  ) => {
    const created = await http()
      .post('/entries')
      .set(headers)
      .send({ localDate, time: '13:00', timeZone: ZONE, note })
      .expect(201);
    const entry = created.body as EntryResponse;
    createdEntries.push({ id: entry.id, headers });
    return entry;
  };

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    maya = {
      Cookie: await cookieFor(app, 'maya@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
  });

  afterAll(async () => {
    for (const entry of createdEntries) {
      await http().delete(`/entries/${entry.id}`).set(entry.headers);
    }
    for (const id of createdSleep) {
      await http().delete(`/sleep/${id}`).set(rana);
    }
    await app.close();
  });

  it('counts entries on each day of the month', async () => {
    await add(rana, '2026-11-04', 'First');
    await add(rana, '2026-11-04', 'Second');
    await add(rana, '2026-11-18', 'Later');

    const body = (await calendar('2026-11').expect(200))
      .body as DiaryCalendarResponse;
    expect(body.month).toBe('2026-11');
    expect(body.days).toEqual(
      expect.arrayContaining([
        { date: '2026-11-04', count: 2 },
        { date: '2026-11-18', count: 1 },
      ]),
    );
    expect(body.days.every((day) => day.date.startsWith('2026-11'))).toBe(true);
  });

  it('leaves out days that have only sleep or doses, and days of other months', async () => {
    await add(rana, '2026-10-31', 'October');
    await add(rana, '2026-12-01', 'December');
    const slept = await http()
      .post('/sleep')
      .set(rana)
      .send({
        localDate: '2026-11-10',
        bedTime: '23:00',
        wokeTime: '07:00',
        timeZone: ZONE,
      })
      .expect(201);
    createdSleep.push((slept.body as SleepResponse).id);

    const body = (await calendar('2026-11').expect(200))
      .body as DiaryCalendarResponse;
    expect(body.days.map((day) => day.date)).not.toContain('2026-10-31');
    expect(body.days.map((day) => day.date)).not.toContain('2026-12-01');
    expect(body.days.map((day) => day.date)).not.toContain('2026-11-10');
  });

  it("does not count another patient's entries", async () => {
    await add(maya, '2026-11-21', 'Maya only');

    const ranaMonth = (await calendar('2026-11').expect(200))
      .body as DiaryCalendarResponse;
    expect(ranaMonth.days.find((day) => day.date === '2026-11-21')).toBe(
      undefined,
    );

    const mayaMonth = (await calendar('2026-11', maya).expect(200))
      .body as DiaryCalendarResponse;
    expect(mayaMonth.days).toEqual(
      expect.arrayContaining([{ date: '2026-11-21', count: 1 }]),
    );
  });

  it('refuses a missing or invalid month', async () => {
    await http().get('/diary/calendar').set(rana).expect(400);
    await calendar('2026-13').expect(400);
    await calendar('November').expect(400);
    await calendar('0000-01').expect(400);
    await calendar('1899-12').expect(400);
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    await http()
      .get('/diary/calendar')
      .query({ month: '2026-11' })
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics.cedar!)
      .expect(403);
  });
});

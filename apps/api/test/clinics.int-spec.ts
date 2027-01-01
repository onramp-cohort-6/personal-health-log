import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryDayResponse,
  MembershipListResponse,
  PatientListResponse,
} from '@repo/contracts';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

// Clinic isolation over HTTP, against the API test database (see env.ts).
// Needs the services: run `npm run services:init` first.
describe('Clinic scope (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};

  async function dayOf(email: string, clinic: string) {
    const row = await prisma.entry.findFirstOrThrow({
      where: {
        clinicId: clinics[clinic],
        patient: { user: { email } },
      },
    });
    return row.localDate.toISOString().slice(0, 10);
  }

  async function entriesAs(email: string, clinic: string) {
    const date = await dayOf(email, clinic);
    const res = await request(app.getHttpServer())
      .get(`/diary/days/${date}`)
      .query({ timeZone: 'Asia/Beirut' })
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics[clinic]!)
      .expect(200);
    return (res.body as DiaryDayResponse).entries;
  }

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /clinics lists only the clinics the user belongs to', async () => {
    const res = await request(app.getHttpServer())
      .get('/clinics')
      .set('Cookie', await cookieFor(app, 'maya@example.test'))
      .expect(200);
    const names = (res.body as MembershipListResponse).memberships
      .map((m) => m.clinic.name)
      .sort();
    expect(names).toEqual(['Cedar Clinic', 'Harbour Clinic']);
  });

  it('GET /diary/days/:date needs the X-Clinic-Id header', async () => {
    await request(app.getHttpServer())
      .get('/diary/days/2026-12-20')
      .query({ timeZone: 'Asia/Beirut' })
      .set('Cookie', await cookieFor(app, 'rana@example.test'))
      .expect(400);
  });

  it('GET /diary/days/:date refuses a clinic the user does not belong to', async () => {
    await request(app.getHttpServer())
      .get('/diary/days/2026-12-20')
      .query({ timeZone: 'Asia/Beirut' })
      .set('Cookie', await cookieFor(app, 'rana@example.test'))
      .set('X-Clinic-Id', clinics.harbour!)
      .expect(403);
  });

  it('a patient sees only their own entries', async () => {
    const rana = await prisma.membership.findFirstOrThrow({
      where: { clinicId: clinics.cedar, user: { email: 'rana@example.test' } },
    });
    const entries = await entriesAs('rana@example.test', 'cedar');
    expect(entries.map((e) => e.note)).toContain(
      'Slept badly, headache since lunch.',
    );
    expect(entries.every((e) => e.patientId === rana.id)).toBe(true);
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'nour@harbour.test'],
  ])('GET /diary/days/:date refuses %s', async (_label, email) => {
    await request(app.getHttpServer())
      .get('/diary/days/2026-12-20')
      .query({ timeZone: 'Asia/Beirut' })
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics.harbour!)
      .expect(403);
  });

  it.each([
    ['a doctor', 'saab@clinics.test', 'harbour'],
    ['somebody from another clinic', 'rana@example.test', 'harbour'],
    ['a clinic that does not exist', 'rana@example.test', 'none'],
  ])('a refusal does not say why: %s', async (_label, email, clinic) => {
    const res = await request(app.getHttpServer())
      .get('/symptoms')
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics[clinic] ?? randomUUID())
      .expect(403);
    expect(res.body).toEqual({
      statusCode: 403,
      message: 'You do not have access to this',
      error: 'Forbidden',
    });
  });

  it("GET /patients lists the doctor's own patients, without diary data", async () => {
    const res = await request(app.getHttpServer())
      .get('/patients')
      .set('Cookie', await cookieFor(app, 'saab@clinics.test'))
      .set('X-Clinic-Id', clinics.cedar!)
      .expect(200);
    const { patients } = res.body as PatientListResponse;

    expect(patients.map((p) => p.name)).toEqual(['Maya', 'Rana']);
    expect(Object.keys(patients[0]!).sort()).toEqual([
      'assignedAt',
      'id',
      'name',
    ]);
  });

  it('GET /patients is empty for a doctor with no assignments', async () => {
    const res = await request(app.getHttpServer())
      .get('/patients')
      .set('Cookie', await cookieFor(app, 'haddad@cedar.test'))
      .set('X-Clinic-Id', clinics.cedar!)
      .expect(200);
    expect((res.body as PatientListResponse).patients).toEqual([]);
  });

  it('GET /patients refuses a patient', async () => {
    await request(app.getHttpServer())
      .get('/patients')
      .set('Cookie', await cookieFor(app, 'rana@example.test'))
      .set('X-Clinic-Id', clinics.cedar!)
      .expect(403);
  });
});

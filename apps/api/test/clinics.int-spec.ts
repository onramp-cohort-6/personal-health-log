import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  EntryListResponse,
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

  async function entriesAs(email: string, clinic: string) {
    const res = await request(app.getHttpServer())
      .get('/entries')
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics[clinic]!)
      .expect(200);
    return (res.body as EntryListResponse).entries;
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

  it('GET /entries needs the X-Clinic-Id header', async () => {
    await request(app.getHttpServer())
      .get('/entries')
      .set('Cookie', await cookieFor(app, 'rana@example.test'))
      .expect(400);
  });

  it('GET /entries refuses a clinic the user does not belong to', async () => {
    await request(app.getHttpServer())
      .get('/entries')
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
  ])('GET /entries refuses %s', async (_label, email) => {
    await request(app.getHttpServer())
      .get('/entries')
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics.harbour!)
      .expect(403);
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

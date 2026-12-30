import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryDayResponse,
  DoseResponse,
  MedicationResponse,
} from '@repo/contracts';
import { diaryToday, localFromMoment, previousDay } from '@repo/time';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';
// The diary day starts at 4, so on today this time has always passed
const PASSED = '04:00';
const started = () => previousDay(previousDay(diaryToday(ZONE)));

describe('Doses (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let rana: { Cookie: string; 'X-Clinic-Id': string };

  const http = () => request(app.getHttpServer());
  const today = () => diaryToday(ZONE);
  const fields = {
    name: 'Propranolol',
    dose: '40 mg',
    times: ['08:00', '20:00'],
    reason: null as string | null,
  };

  const createMed = (body: object = {}) =>
    http()
      .post('/medications')
      .set(rana)
      .send({
        localDate: started(),
        timeZone: ZONE,
        ...fields,
        ...body,
      });

  const day = (date = today()) =>
    http().get(`/diary/days/${date}`).query({ timeZone: ZONE }).set(rana);

  const recordDue = (id: string, body: object) =>
    http()
      .put(`/medications/${id}/doses/due`)
      .set(rana)
      .send({ localDate: today(), timeZone: ZONE, ...body });

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
  });

  afterEach(async () => {
    await prisma.dose.deleteMany();
    for (;;) {
      const leaves = await prisma.medication.findMany({
        where: { replacedBy: null },
        select: { id: true },
      });
      if (leaves.length === 0) break;
      await prisma.medication.deleteMany({
        where: { id: { in: leaves.map((row) => row.id) } },
      });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('records a due dose, repeats the same answer, and refuses the other', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const first = (
      await recordDue(med.id, {
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: PASSED,
      }).expect(200)
    ).body as DoseResponse;
    const again = (
      await recordDue(med.id, {
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: PASSED,
      }).expect(200)
    ).body as DoseResponse;
    expect(again.id).toBe(first.id);

    const other = await recordDue(med.id, {
      scheduledTime: '08:00',
      status: 'SKIPPED',
    }).expect(409);
    expect((other.body as { message: string }).message).toMatch(/Reload/);

    const listed = (await day().expect(200)).body as DiaryDayResponse;
    const row = listed.due.find((item) => item.scheduledTime === '08:00');
    expect(row?.record?.status).toBe('TAKEN');
    expect(
      listed.due.find((item) => item.scheduledTime === '20:00')?.record,
    ).toBeNull();
  });

  it('keeps the old version when switching taken and skipped after a change', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const saved = (
      await recordDue(med.id, {
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: PASSED,
      }).expect(200)
    ).body as DoseResponse;
    const changed = (
      await http()
        .put(`/medications/${med.id}`)
        .set(rana)
        .send({
          timeZone: ZONE,
          updatedAt: iso(med.updatedAt),
          name: med.name,
          dose: '80 mg',
          times: med.times,
          reason: med.reason,
        })
        .expect(200)
    ).body as MedicationResponse;

    const corrected = (
      await http()
        .put(`/doses/${saved.id}`)
        .set(rana)
        .send({ timeZone: ZONE, status: 'SKIPPED' })
        .expect(200)
    ).body as DoseResponse;
    expect(corrected.medicationId).toBe(med.id);
    expect(corrected.status).toBe('SKIPPED');

    const listed = (await day().expect(200)).body as DiaryDayResponse;
    expect(listed.due.find((row) => row.scheduledTime === '08:00')?.dose).toBe(
      '40 mg',
    );
    expect(
      listed.due.find((row) => row.scheduledTime === '20:00')?.medicationId,
    ).toBe(changed.id);
  });

  it('refuses skipping a when-needed dose, and records one when needed', async () => {
    const med = (await createMed({ times: [], reason: 'headache' }).expect(201))
      .body as MedicationResponse;
    const saved = (
      await http()
        .post(`/medications/${med.id}/doses`)
        .set(rana)
        .send({ localDate: today(), timeZone: ZONE, time: PASSED })
        .expect(201)
    ).body as DoseResponse;
    await http()
      .put(`/doses/${saved.id}`)
      .set(rana)
      .send({ timeZone: ZONE, status: 'SKIPPED', time: '09:00' })
      .expect(400);

    const listed = (await day().expect(200)).body as DiaryDayResponse;
    expect(listed.whenNeeded[0]?.records).toHaveLength(1);
    expect(listed.due).toHaveLength(0);
  });

  it('saves a dose after midnight on the diary day, and last night after 4 am', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const late = (
      await recordDue(med.id, {
        localDate: previousDay(today()),
        scheduledTime: '20:00',
        status: 'TAKEN',
        time: '00:20',
      }).expect(200)
    ).body as DoseResponse;
    expect(localFromMoment(new Date(late.takenAt!), ZONE)).toEqual({
      date: today(),
      time: '00:20',
    });

    const morning = (
      await recordDue(med.id, {
        localDate: previousDay(today()),
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: PASSED,
        nextMorning: true,
      }).expect(200)
    ).body as DoseResponse;
    const corrected = (
      await http()
        .put(`/doses/${morning.id}`)
        .set(rana)
        .send({
          timeZone: ZONE,
          status: 'TAKEN',
          time: '04:01',
          nextMorning: true,
        })
        .expect(200)
    ).body as DoseResponse;
    expect(corrected.takenAt).not.toBe(morning.takenAt);
  });

  it('sets canDelete from a dose on another day, and uses a past schedule', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    await recordDue(med.id, {
      localDate: previousDay(today()),
      scheduledTime: '08:00',
      status: 'TAKEN',
      time: PASSED,
    }).expect(200);

    const listed = (await day().expect(200)).body as DiaryDayResponse;
    expect(listed.due[0]?.canDelete).toBe(false);

    await http()
      .put(`/medications/${med.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: iso(med.updatedAt),
        name: med.name,
        dose: '80 mg',
        times: med.times,
        reason: med.reason,
      })
      .expect(200);

    const past = (await day(previousDay(today())).expect(200))
      .body as DiaryDayResponse;
    expect(past.due.find((row) => row.scheduledTime === '08:00')?.dose).toBe(
      '40 mg',
    );
  });

  it('refuses a dose that is no longer on the list', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    await http()
      .put(`/medications/${med.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: iso(med.updatedAt),
        name: med.name,
        dose: '80 mg',
        times: ['09:00'],
        reason: med.reason,
      })
      .expect(200);
    await recordDue(med.id, {
      scheduledTime: '08:00',
      status: 'TAKEN',
      time: PASSED,
    }).expect(409);

    const needed = (
      await createMed({ name: 'Ibuprofen', times: [] }).expect(201)
    ).body as MedicationResponse;
    await http()
      .put(`/medications/${needed.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: iso(needed.updatedAt),
        name: needed.name,
        dose: needed.dose,
        times: ['21:00'],
        reason: needed.reason,
      })
      .expect(200);
    await http()
      .post(`/medications/${needed.id}/doses`)
      .set(rana)
      .send({ localDate: today(), timeZone: ZONE, time: PASSED })
      .expect(409);
  });

  it('gives two identical answers at once the same dose', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const tick = () =>
      recordDue(med.id, { scheduledTime: '08:00', status: 'SKIPPED' });
    for (let round = 0; round < 10; round++) {
      const answers = await Promise.all([tick(), tick()]);
      expect(answers.map(({ status }) => status)).toEqual([200, 200]);
      const [one, two] = answers.map(({ body }) => body as DoseResponse);
      expect(one!.id).toBe(two!.id);
      await http().delete(`/doses/${one!.id}`).set(rana).expect(204);
    }
  }, 30_000);

  it('answers a dose and a stop sent together with a success or a 409', async () => {
    for (let round = 0; round < 15; round++) {
      const med = (await createMed({ name: `Race ${round}` }).expect(201))
        .body as MedicationResponse;
      const [dose, stopped] = await Promise.all([
        recordDue(med.id, { scheduledTime: '08:00', status: 'SKIPPED' }),
        http()
          .post(`/medications/${med.id}/stop`)
          .set(rana)
          .send({ timeZone: ZONE }),
      ]);
      expect([200, 409]).toContain(dose.status);
      expect([204, 409]).toContain(stopped.status);
    }
  }, 30_000);

  it('keeps the zone of a dose when it is corrected from another zone', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const saved = (
      await recordDue(med.id, {
        localDate: previousDay(today()),
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: '08:05',
      }).expect(200)
    ).body as DoseResponse;
    const corrected = (
      await http()
        .put(`/doses/${saved.id}`)
        .set(rana)
        .send({ timeZone: 'America/New_York', status: 'TAKEN', time: '08:30' })
        .expect(200)
    ).body as DoseResponse;
    expect(corrected.timeZone).toBe(ZONE);
    expect(+new Date(corrected.takenAt!) - +new Date(saved.takenAt!)).toBe(
      25 * 60_000,
    );
  });

  it('records the doses of a past first day, after adding a medication again', async () => {
    const first = previousDay(today());
    const med = (await createMed({ localDate: first }).expect(201))
      .body as MedicationResponse;
    await recordDue(med.id, {
      localDate: first,
      scheduledTime: '08:00',
      status: 'TAKEN',
      time: '08:05',
    }).expect(200);
  });

  it('undoes a dose', async () => {
    const med = (await createMed().expect(201)).body as MedicationResponse;
    const saved = (
      await recordDue(med.id, {
        scheduledTime: '08:00',
        status: 'SKIPPED',
      }).expect(200)
    ).body as DoseResponse;
    await http().delete(`/doses/${saved.id}`).set(rana).expect(204);
    const listed = (await day().expect(200)).body as DiaryDayResponse;
    expect(
      listed.due.find((row) => row.scheduledTime === '08:00')?.record,
    ).toBeNull();
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    const headers = {
      Cookie: await cookieFor(app, email),
      'X-Clinic-Id': clinics.cedar!,
    };
    await http()
      .put('/medications/00000000-0000-4000-8000-000000000001/doses/due')
      .set(headers)
      .send({
        localDate: today(),
        timeZone: ZONE,
        scheduledTime: '08:00',
        status: 'SKIPPED',
      })
      .expect(403);
  });

  it("answers 404 for another patient's dose", async () => {
    const maya = await prisma.membership.findFirstOrThrow({
      where: {
        clinicId: clinics.cedar,
        user: { email: 'maya@example.test' },
      },
    });
    const med = await prisma.medication.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: maya.id,
        name: 'Maya only',
        dose: '10 mg',
        times: ['09:00'],
        startedOn: new Date(`${previousDay(today())}T00:00:00.000Z`),
      },
    });
    const row = await prisma.dose.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: maya.id,
        medicationId: med.id,
        localDate: new Date(`${today()}T00:00:00.000Z`),
        scheduledTime: '09:00',
        status: 'TAKEN',
        takenAt: new Date(),
        timeZone: ZONE,
      },
    });
    await http()
      .put(`/doses/${row.id}`)
      .set(rana)
      .send({ timeZone: ZONE, status: 'SKIPPED' })
      .expect(404);
    await http().delete(`/doses/${row.id}`).set(rana).expect(404);
  });
});

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

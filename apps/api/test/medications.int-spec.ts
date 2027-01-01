import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryDayResponse,
  MedicationListResponse,
  MedicationResponse,
} from '@repo/contracts';
import { diaryToday, nextDay, previousDay } from '@repo/time';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';
const WEST = 'Etc/GMT+12';

describe('Medications (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let rana: { Cookie: string; 'X-Clinic-Id': string };
  let ranaId: string;

  const http = () => request(app.getHttpServer());
  const today = () => diaryToday(ZONE);
  const fields = {
    name: 'Propranolol',
    dose: '40 mg',
    times: ['08:00', '20:00'],
    reason: null as string | null,
  };

  const create = (body: object = {}) =>
    http()
      .post('/medications')
      .set(rana)
      .send({ localDate: today(), timeZone: ZONE, ...fields, ...body });

  const change = (row: MedicationResponse, body: object = {}) =>
    http()
      .put(`/medications/${row.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: iso(row.updatedAt),
        name: row.name,
        dose: row.dose,
        times: row.times,
        reason: row.reason,
        instructions: row.instructions,
        ...body,
      });

  const stop = (id: string, timeZone = ZONE) =>
    http().post(`/medications/${id}/stop`).set(rana).send({ timeZone });

  const remove = (id: string) => http().delete(`/medications/${id}`).set(rana);

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    ranaId = (
      await prisma.membership.findFirstOrThrow({
        where: {
          clinicId: clinics.cedar,
          user: { email: 'rana@example.test' },
        },
      })
    ).id;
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

  it('adds a medication on the day on screen, and sorts the times', async () => {
    const saved = (
      await create({
        localDate: previousDay(today()),
        times: ['20:00', '08:00'],
      }).expect(201)
    ).body as MedicationResponse;
    expect(saved.startedOn).toBe(previousDay(today()));
    expect(saved.endedOn).toBeNull();
    expect(saved.times).toEqual(['08:00', '20:00']);
    expect(saved.replacesId).toBeNull();
  });

  it('corrects the name on every version, and starts nothing new', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const changed = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    expect(changed.id).not.toBe(first.id);
    expect(changed.replacesId).toBe(first.id);

    const renamed = (await change(changed, { name: 'Inderal' }).expect(200))
      .body as MedicationResponse;
    expect(renamed.id).toBe(changed.id);
    expect(renamed.name).toBe('Inderal');
    const old = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(old.name).toBe('Inderal');
    expect(old.dose).toBe('40 mg');
  });

  it('saves the instructions, and edits them on every version', async () => {
    const first = (
      await create({
        localDate: previousDay(today()),
        instructions: ' After a meal ',
      }).expect(201)
    ).body as MedicationResponse;
    expect(first.instructions).toBe('After a meal');

    // A new dose keeps them, and new instructions start no new version
    const changed = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    expect(changed.id).not.toBe(first.id);
    expect(changed.instructions).toBe('After a meal');
    const edited = (
      await change(changed, { instructions: 'Before bed' }).expect(200)
    ).body as MedicationResponse;
    expect(edited.id).toBe(changed.id);
    const { medications } = (
      await http().get('/medications').set(rana).expect(200)
    ).body as MedicationListResponse;
    expect(
      medications[0]!.versions.map(({ instructions }) => instructions),
    ).toEqual(['Before bed', 'Before bed']);

    const zone = encodeURIComponent(ZONE);
    const shown = (
      await http()
        .get(`/diary/days/${today()}?timeZone=${zone}`)
        .set(rana)
        .expect(200)
    ).body as DiaryDayResponse;
    expect(shown.due[0]!.instructions).toBe('Before bed');
    expect(shown.due[0]!.current!.instructions).toBe('Before bed');

    const cleared = (await change(edited, { instructions: '  ' }).expect(200))
      .body as MedicationResponse;
    expect(cleared.instructions).toBeNull();
    await change(cleared, { instructions: 'x'.repeat(201) }).expect(400);
  });

  it('corrects the name, the instructions and the reason on every version along with a new dose', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const changed = (
      await change(first, {
        name: 'Inderal',
        instructions: 'Before bed',
        dose: '80 mg',
        reason: 'Migraine',
      }).expect(200)
    ).body as MedicationResponse;
    expect(changed.replacesId).toBe(first.id);
    const old = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(old).toMatchObject({
      name: 'Inderal',
      instructions: 'Before bed',
      dose: '40 mg',
      reason: 'Migraine',
    });
  });

  it('treats the same times in another order as no change', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const same = (
      await change(first, { times: ['20:00', '08:00'] }).expect(200)
    ).body as MedicationResponse;
    expect(same.id).toBe(first.id);
    expect(same.endedOn).toBeNull();
  });

  it('ends yesterday and starts today when no dose is recorded today', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const next = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    expect(next.startedOn).toBe(today());
    expect(next.dose).toBe('80 mg');
    const old = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(day(old.endedOn)).toBe(previousDay(today()));
  });

  it('makes a crossover day when a dose is already recorded today', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await recordDose(first.id, today());
    const next = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    expect(next.startedOn).toBe(today());
    const old = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(day(old.endedOn)).toBe(today());
  });

  it('corrects a version that started today and has no dose yet', async () => {
    const first = (await create().expect(201)).body as MedicationResponse;
    const edited = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    expect(edited.id).toBe(first.id);
    expect(edited.dose).toBe('80 mg');
    expect(await prisma.medication.count()).toBe(1);
  });

  it('asks the same questions of a second change on the same day', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await recordDose(first.id, today());
    const second = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    const third = (await change(second, { dose: '120 mg' }).expect(200))
      .body as MedicationResponse;
    expect(third.id).toBe(second.id);
    expect(third.dose).toBe('120 mg');

    await recordDose(second.id, today());
    const fourth = (await change(third, { dose: '160 mg' }).expect(200))
      .body as MedicationResponse;
    expect(fourth.id).not.toBe(second.id);
    expect(fourth.startedOn).toBe(today());
    const ended = await prisma.medication.findUniqueOrThrow({
      where: { id: second.id },
    });
    expect(day(ended.endedOn)).toBe(today());
  });

  it('undoes a change without a trace, unless a dose was taken', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await recordDose(first.id, today());
    const to = async (row: MedicationResponse, dose: string) =>
      (await change(row, { dose, name: 'Inderal' }).expect(200))
        .body as MedicationResponse;
    const undone = await to(await to(first, '80 mg'), '40 mg');
    expect(undone).toMatchObject({ id: first.id, name: 'Inderal' });
    expect(undone.endedOn).toBeNull();
    expect(await prisma.medication.count()).toBe(1);

    const taken = await to(undone, '80 mg');
    await recordDose(taken.id, today());
    expect((await to(taken, '40 mg')).replacesId).toBe(taken.id);
    expect(await prisma.medication.count()).toBe(3);
  });

  it('refuses the same time twice, and a day that has not happened', async () => {
    const twice = await create({ times: ['08:00', '08:00'] }).expect(400);
    expect((twice.body as { message: string }).message).toMatch(/twice/);
    await create({ localDate: nextDay(today()) }).expect(400);
  });

  it('deletes a medication stopped on its first day', async () => {
    const first = (await create().expect(201)).body as MedicationResponse;
    await stop(first.id).expect(204);
    expect(await prisma.medication.count()).toBe(0);
  });

  it('deletes a version that started today and has no recorded dose', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const second = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    await stop(second.id).expect(204);
    expect(
      await prisma.medication.findUnique({ where: { id: second.id } }),
    ).toBeNull();
    const old = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(day(old.endedOn)).toBe(previousDay(today()));
  });

  it('ends today when a dose is already recorded today', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await recordDose(first.id, today());
    await stop(first.id).expect(204);
    const row = await prisma.medication.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(day(row.endedOn)).toBe(today());
  });

  it('stops on the start date after a flight west', async () => {
    const start = nextDay(diaryToday(WEST));
    const row = await prisma.medication.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: ranaId,
        name: 'Propranolol',
        dose: '40 mg',
        times: ['08:00'],
        startedOn: new Date(`${start}T00:00:00.000Z`),
      },
    });
    await recordDose(row.id, start);
    await stop(row.id, WEST).expect(204);
    const stopped = await prisma.medication.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(day(stopped.endedOn)).toBe(start);
  });

  it('refuses changing or stopping an old or stopped version', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const next = (await change(first, { dose: '80 mg' }).expect(200))
      .body as MedicationResponse;
    await change(first, { dose: '80 mg' }).expect(409);
    await stop(first.id).expect(409);

    await recordDose(next.id, today());
    await stop(next.id).expect(204);
    const stopped = await prisma.medication.findUniqueOrThrow({
      where: { id: next.id },
    });
    await http()
      .put(`/medications/${next.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: stopped.updatedAt.toISOString(),
        ...fields,
        dose: '80 mg',
      })
      .expect(409);
    await stop(next.id).expect(409);
  });

  it('refuses an edit from an out-of-date page', async () => {
    const first = (await create().expect(201)).body as MedicationResponse;
    await change(first, { name: 'Inderal' }).expect(200);
    const stale = await change(first, { name: 'Other' }).expect(409);
    expect((stale.body as { message: string }).message).toMatch(/Reload/);
  });

  it('lets only one of two changes at once succeed', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const [a, b] = await Promise.all([
      change(first, { dose: '80 mg' }),
      change(first, { dose: '120 mg' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await prisma.medication.count({ where: { endedOn: null } })).toBe(1);
  });

  it('lets only one of a change and a stop at once succeed', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    const [changed, stopped] = await Promise.all([
      change(first, { dose: '80 mg' }),
      stop(first.id),
    ]);
    const statuses = [changed.status, stopped.status].sort();
    expect(statuses[0]).toBeLessThan(300);
    expect(statuses[1]).toBe(409);
    const current = await prisma.medication.findMany({
      where: { endedOn: null },
    });
    expect(current.length).toBeLessThanOrEqual(1);
  });

  it('deletes every version, and refuses when any has a dose', async () => {
    const first = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await change(first, { dose: '80 mg' }).expect(200);
    await remove(first.id).expect(204);
    expect(await prisma.medication.count()).toBe(0);

    const again = (
      await create({ localDate: previousDay(today()) }).expect(201)
    ).body as MedicationResponse;
    await recordDose(again.id, previousDay(today()));
    const refused = await remove(again.id).expect(409);
    expect((refused.body as { message: string }).message).toMatch(/doses/);
  });

  it('deletes only the chosen one of a medication added twice', async () => {
    const first = (await create().expect(201)).body as MedicationResponse;
    const second = (await create().expect(201)).body as MedicationResponse;
    await remove(second.id).expect(204);
    const left = await prisma.medication.findMany({ select: { id: true } });
    expect(left).toEqual([{ id: first.id }]);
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
      .post('/medications')
      .set(headers)
      .send({ localDate: today(), timeZone: ZONE, ...fields })
      .expect(403);
  });

  it('lists the current ones by name, then the stopped, with versions', async () => {
    const started = previousDay(previousDay(today()));
    const add = async (name: string) =>
      (await create({ localDate: started, name }).expect(201))
        .body as MedicationResponse;
    const list = async (headers = rana) =>
      (await http().get('/medications').set(headers).expect(200))
        .body as MedicationListResponse;

    const stopped = await add('Amoxicillin');
    await stop(stopped.id).expect(204);
    const old = await add('Propranolol');
    await recordDose(old.id, started);
    await change(old, { dose: '80 mg' }).expect(200);
    await add('Magnesium');

    const { medications } = await list();
    expect(
      medications.map(({ versions, canDelete }) => [
        versions[0]!.name,
        versions.map((version) => version.dose),
        canDelete,
      ]),
    ).toEqual([
      ['Magnesium', ['40 mg'], true],
      ['Propranolol', ['80 mg', '40 mg'], false],
      ['Amoxicillin', ['40 mg'], true],
    ]);
    expect(medications[2]!.versions[0]!.endedOn).toBe(today());

    const maya = {
      Cookie: await cookieFor(app, 'maya@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    expect((await list(maya)).medications).toEqual([]);
  });

  it.each(['saab@clinics.test', 'haddad@cedar.test'])(
    'refuses the list to %s, who is not a patient',
    async (email) => {
      await http()
        .get('/medications')
        .set({
          Cookie: await cookieFor(app, email),
          'X-Clinic-Id': clinics.cedar!,
        })
        .expect(403);
    },
  );

  it("answers 404 for another patient's medication", async () => {
    const maya = await prisma.membership.findFirstOrThrow({
      where: {
        clinicId: clinics.cedar,
        user: { email: 'maya@example.test' },
      },
    });
    const row = await prisma.medication.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: maya.id,
        name: 'Maya only',
        dose: '10 mg',
        times: ['09:00'],
        startedOn: new Date(`${today()}T00:00:00.000Z`),
      },
    });
    await http()
      .put(`/medications/${row.id}`)
      .set(rana)
      .send({
        timeZone: ZONE,
        updatedAt: row.updatedAt.toISOString(),
        ...fields,
      })
      .expect(404);
    await stop(row.id).expect(404);
    await remove(row.id).expect(404);
  });

  async function recordDose(medicationId: string, localDate: string) {
    await prisma.dose.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: ranaId,
        medicationId,
        localDate: new Date(`${localDate}T00:00:00.000Z`),
        scheduledTime: '08:00',
        status: 'TAKEN',
        takenAt: new Date(`${localDate}T06:00:00.000Z`),
        timeZone: ZONE,
      },
    });
  }
});

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function day(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

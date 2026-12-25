import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma as basePrisma } from '../src/client';
import { scopedClient } from '../src/tenancy/scoped-client';
import { runWithScope, ScopeError } from '../src/tenancy/scope';
import { findActiveMembership } from '../src/tenancy/auth-lookups';
import { resetAndSeed } from './reset';
import type { SeedResult } from '../prisma/seed-data';

/**
 * The diary tables: who can reach them, and the rules the database enforces.
 * Rana (Cedar) owns one row in each. Dr Saab is her doctor, and she shares her
 * entries with him here, so the tests prove that sharing entries does not open
 * the rest of the diary. Dr Haddad is an admin at Cedar.
 */

const db = scopedClient(basePrisma);
const ZONE = 'Asia/Beirut';
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const DAY = day('2026-12-20');

let s: SeedResult;
let rana: { clinicId: string; patientId: string };
let maya: { clinicId: string; patientId: string };
/** IDs of Rana's rows, by model. */
let own: Record<Model, string>;

const MODELS = [
  'symptom',
  'entrySymptom',
  'medication',
  'dose',
  'sleepRecord',
] as const;
type Model = (typeof MODELS)[number];

async function as<T>(
  person: keyof SeedResult['users'],
  clinic: keyof SeedResult['clinics'],
  fn: () => Promise<T>,
): Promise<T> {
  const membership = await findActiveMembership(
    basePrisma,
    s.users[person],
    s.clinics[clinic],
  );
  if (!membership) throw new Error(`${person} is not a member of ${clinic}`);
  return runWithScope(membership, fn);
}

const libraryId = async (name: string) =>
  (
    await basePrisma.symptom.findFirstOrThrow({
      where: { name, clinicId: null },
    })
  ).id;

beforeEach(async () => {
  s = await resetAndSeed();
  rana = { clinicId: s.clinics.cedar, patientId: s.m['rana@cedar']! };
  maya = { clinicId: s.clinics.cedar, patientId: s.m['maya@cedar']! };

  await basePrisma.careAssignment.updateMany({
    where: { patientId: rana.patientId },
    data: { sharesEntries: true },
  });

  const symptom = await basePrisma.symptom.create({
    data: { ...rana, name: 'Tingling hands' },
  });
  const entrySymptom = await basePrisma.entrySymptom.create({
    data: {
      ...rana,
      entryId: s.entries['rana-1']!,
      symptomId: symptom.id,
      severity: 2,
    },
  });
  const medication = await basePrisma.medication.create({
    data: { ...rana, name: 'Propranolol', times: ['08:00'], startedOn: DAY },
  });
  const dose = await basePrisma.dose.create({
    data: {
      ...rana,
      medicationId: medication.id,
      localDate: DAY,
      scheduledTime: '08:00',
      status: 'SKIPPED',
      timeZone: ZONE,
    },
  });
  const sleepRecord = await basePrisma.sleepRecord.create({
    data: {
      ...rana,
      bedAt: new Date('2026-12-19T21:00:00Z'),
      wokeAt: new Date('2026-12-20T05:00:00Z'),
      localDate: DAY,
      timeZone: ZONE,
    },
  });
  own = {
    symptom: symptom.id,
    entrySymptom: entrySymptom.id,
    medication: medication.id,
    dose: dose.id,
    sleepRecord: sleepRecord.id,
  };
});

afterAll(async () => {
  await basePrisma.$disconnect();
});

/** The same call on any model: their typed signatures differ. */
const on = (model: Model) => db[model] as any;

/** A valid new row for each model, without its clinic or owner. */
async function newRow(model: Model): Promise<Record<string, unknown>> {
  switch (model) {
    case 'symptom':
      return { name: 'Cold feet' };
    case 'entrySymptom':
      return {
        entryId: s.entries['rana-1'],
        symptomId: await libraryId('Nausea'),
        severity: 3,
      };
    case 'medication':
      return { name: 'Ibuprofen', times: [], startedOn: DAY };
    case 'dose':
      return {
        medicationId: own.medication,
        localDate: day('2026-12-21'),
        scheduledTime: '08:00',
        status: 'TAKEN',
        takenAt: new Date('2026-12-21T06:05:00Z'),
        timeZone: ZONE,
      };
    case 'sleepRecord':
      return {
        bedAt: new Date('2026-12-20T12:00:00Z'),
        wokeAt: new Date('2026-12-20T13:00:00Z'),
        localDate: DAY,
        timeZone: ZONE,
      };
  }
}

describe.each(MODELS)('%s', (model) => {
  const find = () => on(model).findUnique({ where: { id: own[model] } });
  const remove = (): Promise<{ count: number }> =>
    on(model).deleteMany({ where: { id: own[model] } });

  it('is readable by the patient who owns it', async () => {
    expect(await as('rana', 'cedar', find)).not.toBeNull();
  });

  it('is hidden from everyone else', async () => {
    expect(await as('maya', 'cedar', find)).toBeNull(); // another patient
    expect(await as('saab', 'cedar', find)).toBeNull(); // her doctor
    expect(await as('haddad', 'cedar', find)).toBeNull(); // an admin
    expect(await as('karim', 'harbour', find)).toBeNull(); // another clinic
  });

  it('can be deleted only by its owner', async () => {
    expect((await as('maya', 'cedar', remove)).count).toBe(0);
    expect((await as('saab', 'cedar', remove)).count).toBe(0);
    expect((await as('haddad', 'cedar', remove)).count).toBe(0);
  });

  it('is created for the acting patient, in the active clinic', async () => {
    const data = await newRow(model);
    const row = await as('rana', 'cedar', () => on(model).create({ data }));
    expect(row).toMatchObject(rana);
  });

  it('cannot be created by staff, or for another patient', async () => {
    const data = await newRow(model);
    const create = (extra = {}) =>
      on(model).create({ data: { ...data, ...extra } });
    await expect(as('saab', 'cedar', () => create())).rejects.toBeInstanceOf(
      ScopeError,
    );
    await expect(as('haddad', 'cedar', () => create())).rejects.toBeInstanceOf(
      ScopeError,
    );
    await expect(
      as('rana', 'cedar', () => create({ patientId: maya.patientId })),
    ).rejects.toBeInstanceOf(ScopeError);
  });

  it('cannot be given to another patient', async () => {
    const attempt = as('rana', 'cedar', () =>
      on(model).update({
        where: { id: own[model] },
        data: { patientId: maya.patientId },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });
});

describe('the symptom library', () => {
  it("is readable by everyone, next to the patient's own symptoms", async () => {
    const names = async (person: 'rana' | 'maya' | 'saab') =>
      (await as(person, 'cedar', () => db.symptom.findMany()))
        .map((r) => r.name)
        .sort();
    const library = await names('saab');
    expect(library).toHaveLength(9);
    expect(await names('maya')).toEqual(library);
    expect(await names('rana')).toEqual([...library, 'Tingling hands'].sort());
  });

  it('cannot be changed, deleted or added to', async () => {
    const id = await libraryId('Headache');
    const rename = as('rana', 'cedar', () =>
      db.symptom.updateMany({ where: { id }, data: { name: 'x' } }),
    );
    expect((await rename).count).toBe(0);
    const remove = as('rana', 'cedar', () =>
      db.symptom.deleteMany({ where: { id } }),
    );
    expect((await remove).count).toBe(0);
    const add = as('rana', 'cedar', () =>
      db.symptom.create({ data: { name: 'x', clinicId: null } }),
    );
    await expect(add).rejects.toBeInstanceOf(ScopeError);
  });
});

describe('diary relations', () => {
  it.each(['customSymptoms', 'medications', 'sleepRecords'])(
    'cannot reach %s through a membership',
    async (relation) => {
      const attempt = as('haddad', 'cedar', () =>
        db.membership.findMany({ include: { [relation]: true } as any }),
      );
      await expect(attempt).rejects.toBeInstanceOf(ScopeError);
    },
  );

  it('cannot reach symptoms through an entry, or doses through a medication', async () => {
    await expect(
      as('saab', 'cedar', () =>
        db.entry.findMany({ include: { symptoms: true } }),
      ),
    ).rejects.toBeInstanceOf(ScopeError);
    await expect(
      as('rana', 'cedar', () =>
        db.medication.findMany({ include: { doses: true } }),
      ),
    ).rejects.toBeInstanceOf(ScopeError);
  });

  it("cannot take over another patient's medication through replacedBy", async () => {
    const attempt = as('maya', 'cedar', () =>
      db.medication.create({
        data: {
          name: 'x',
          times: [],
          startedOn: DAY,
          replacedBy: { connect: { id: own.medication } },
        } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });
});

describe('links between diary rows', () => {
  it("refuses a dose of another patient's medication", async () => {
    const data = await newRow('dose');
    const attempt = as('maya', 'cedar', () => on('dose').create({ data }));
    await expect(attempt).rejects.toMatchObject({ code: 'P2003' });
  });

  it("refuses a symptom on another patient's entry", async () => {
    const data = await newRow('entrySymptom');
    const attempt = as('maya', 'cedar', () =>
      on('entrySymptom').create({ data }),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'P2003' });
  });

  it("refuses a medication that replaces another patient's", async () => {
    const data = {
      ...(await newRow('medication')),
      replacesId: own.medication,
    };
    const attempt = as('maya', 'cedar', () =>
      on('medication').create({ data }),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'P2003' });
  });

  it('lets a medication be replaced once', async () => {
    const data = {
      ...(await newRow('medication')),
      replacesId: own.medication,
    };
    const replace = () =>
      as('rana', 'cedar', () => on('medication').create({ data }));
    await expect(replace()).resolves.toBeDefined();
    await expect(replace()).rejects.toMatchObject({ code: 'P2002' });
  });

  it('deletes the symptoms of an entry with the entry', async () => {
    await as('rana', 'cedar', () =>
      db.entry.delete({ where: { id: s.entries['rana-1']! } }),
    );
    expect(await basePrisma.entrySymptom.count()).toBe(0);
    expect(await basePrisma.symptom.count({ where: { id: own.symptom } })).toBe(
      1,
    );
  });

  it('refuses to delete a medication with recorded doses', async () => {
    const attempt = as('rana', 'cedar', () =>
      db.medication.delete({ where: { id: own.medication } }),
    );
    await expect(attempt).rejects.toThrow();
  });

  it("never turns a patient's own symptoms into library ones", async () => {
    // A patient with nothing but one symptom of their own
    const user = await basePrisma.user.create({
      data: { name: 'New', email: 'new@example.test' },
    });
    const member = await basePrisma.membership.create({
      data: {
        clinicId: s.clinics.cedar,
        userId: user.id,
        roles: ['PATIENT'],
      },
    });
    await basePrisma.symptom.create({
      data: {
        clinicId: s.clinics.cedar,
        patientId: member.id,
        name: 'Private',
      },
    });
    await expect(
      basePrisma.membership.delete({ where: { id: member.id } }),
    ).rejects.toThrow();
  });
});

describe('rules in the database', () => {
  const entry = (mood: number) =>
    basePrisma.entry.create({
      data: {
        ...rana,
        occurredAt: new Date(),
        localDate: DAY,
        timeZone: ZONE,
        mood,
      },
    });

  it('keeps mood from 1 to 5', async () => {
    await expect(entry(0)).rejects.toThrow(/entries_mood_range/);
    await expect(entry(6)).rejects.toThrow(/entries_mood_range/);
    await expect(entry(5)).resolves.toMatchObject({ note: null });
  });

  it('keeps severity from 1 to 5', async () => {
    const data = { ...rana, ...(await newRow('entrySymptom')) } as any;
    for (const severity of [0, 6]) {
      await expect(
        basePrisma.entrySymptom.create({ data: { ...data, severity } }),
      ).rejects.toThrow(/entry_symptoms_severity_range/);
    }
  });

  it('refuses a medication that ends before it starts', async () => {
    const attempt = basePrisma.medication.update({
      where: { id: own.medication },
      data: { endedOn: day('2026-12-19') },
    });
    await expect(attempt).rejects.toThrow(/medications_dates_in_order/);
  });

  it.each<[string, Record<string, unknown>]>([
    ['taken with no time taken', { status: 'TAKEN', takenAt: null }],
    ['skipped with a time taken', { status: 'SKIPPED' }],
    [
      'skipped when it was never due',
      { status: 'SKIPPED', takenAt: null, scheduledTime: null },
    ],
  ])('refuses a dose %s', async (_label, change) => {
    const data = { ...rana, ...(await newRow('dose')), ...change } as any;
    await expect(basePrisma.dose.create({ data })).rejects.toThrow(
      /doses_status_matches/,
    );
  });

  it('allows one answer per due dose, and any number when needed', async () => {
    const data = { ...rana, ...(await newRow('dose')) } as any;
    await basePrisma.dose.create({ data });
    await expect(basePrisma.dose.create({ data })).rejects.toMatchObject({
      code: 'P2002',
    });
    const whenNeeded = { ...data, scheduledTime: null };
    await basePrisma.dose.create({ data: whenNeeded });
    await expect(
      basePrisma.dose.create({ data: whenNeeded }),
    ).resolves.toBeDefined();
  });

  const sleep = (bedAt: string, wokeAt: string, owner = rana) =>
    basePrisma.sleepRecord.create({
      data: {
        ...owner,
        bedAt: new Date(bedAt),
        wokeAt: new Date(wokeAt),
        localDate: DAY,
        timeZone: ZONE,
      },
    });

  it('refuses sleep that ends before it starts, or lasts over 24 hours', async () => {
    await expect(
      sleep('2026-12-10T08:00:00Z', '2026-12-10T07:00:00Z'),
    ).rejects.toThrow(/sleep_records_length/);
    await expect(
      sleep('2026-12-10T08:00:00Z', '2026-12-11T08:01:00Z'),
    ).rejects.toThrow(/sleep_records_length/);
  });

  it('refuses overlapping sleep, for one patient only', async () => {
    // Rana already slept from 21:00 to 05:00
    await expect(
      sleep('2026-12-20T04:00:00Z', '2026-12-20T06:00:00Z'),
    ).rejects.toThrow(/sleep_records_no_overlap/);
    await expect(
      sleep('2026-12-20T05:00:00Z', '2026-12-20T06:00:00Z'),
    ).resolves.toBeDefined(); // starts as the other ends
    await expect(
      sleep('2026-12-20T04:00:00Z', '2026-12-20T06:00:00Z', maya),
    ).resolves.toBeDefined();
  });

  it('refuses a symptom with a clinic but no patient', async () => {
    await expect(
      basePrisma.symptom.create({
        data: { clinicId: s.clinics.cedar, name: 'x' },
      }),
    ).rejects.toThrow(/symptoms_library_or_owned/);
  });

  it('keeps symptom names unique per owner, ignoring case', async () => {
    const create = (name: string, owner = {}) =>
      basePrisma.symptom.create({ data: { ...owner, name } });
    await expect(create('tingling HANDS', rana)).rejects.toThrow();
    await expect(create('headache')).rejects.toThrow(); // in the library
    await expect(create('Tingling hands', maya)).resolves.toBeDefined();
  });
});

import type { PrismaClient } from '../src/generated/prisma/client';
import {
  TIME_ZONE,
  calendarDateOf,
  diaryDayOf,
  momentFromLocal,
  shiftDiaryDay,
  type SeedResult,
} from './seed-data';

const DAYS = 30;

const NOTES = [
  'Headache after lunch.',
  'Tired, but the afternoon was better.',
  'Neck pain at the desk.',
  'Slept in and felt steadier.',
  'Busy day, mild headache in the evening.',
];

/**
 * About 30 days of entries, sleep and doses for Rana. Tests keep the small seed
 * in seed-data.ts, so this runs only from `npm run db:seed`.
 */
export async function seedHistory(
  prisma: PrismaClient,
  seed: SeedResult,
): Promise<void> {
  const clinicId = seed.clinics.cedar;
  const patientId = seed.m['rana@cedar']!;
  const owner = { clinicId, patientId };
  const now = new Date();
  const today = diaryDayOf(now, TIME_ZONE);
  const startedOn = new Date(`${shiftDiaryDay(today, 1 - DAYS)}T00:00:00Z`);

  const headache = await prisma.symptom.findFirstOrThrow({
    where: { name: 'Headache', clinicId: null },
  });
  const fatigue = await prisma.symptom.findFirstOrThrow({
    where: { name: 'Fatigue', clinicId: null },
  });
  const ownSymptom = await prisma.symptom.create({
    data: { ...owner, name: 'Tingling hands' },
  });

  const propranolol = await prisma.medication.create({
    data: {
      ...owner,
      name: 'Propranolol',
      dose: '40 mg',
      instructions: 'With a full glass of water',
      times: ['08:00', '20:00'],
      startedOn,
    },
  });
  const ibuprofen = await prisma.medication.create({
    data: {
      ...owner,
      name: 'Ibuprofen',
      dose: '200 mg',
      instructions: 'After a meal',
      times: [],
      reason: 'Headache',
      startedOn,
    },
  });

  for (let ago = DAYS - 1; ago >= 0; ago--) {
    const day = shiftDiaryDay(today, -ago);
    const localDate = new Date(`${day}T00:00:00Z`);

    await addSleep(prisma, owner, day, ago);
    await addDoses(prisma, owner, propranolol.id, ibuprofen.id, day, now);
    await addEntries(
      prisma,
      owner,
      day,
      localDate,
      ago,
      now,
      headache.id,
      fatigue.id,
      ownSymptom.id,
    );
  }
}

async function addSleep(
  prisma: PrismaClient,
  owner: { clinicId: string; patientId: string },
  day: string,
  ago: number,
) {
  if (ago === 4) return;
  const wokeAt = momentFromLocal(
    day,
    ago % 6 === 0 ? '08:10' : '07:05',
    TIME_ZONE,
  );
  const bedAt =
    ago % 5 === 0
      ? momentFromLocal(day, '00:20', TIME_ZONE)
      : momentFromLocal(shiftDiaryDay(day, -1), '23:30', TIME_ZONE);
  if (wokeAt > new Date() || bedAt >= wokeAt) return;
  await prisma.sleepRecord.create({
    data: {
      ...owner,
      bedAt,
      wokeAt,
      localDate: new Date(`${day}T00:00:00Z`),
      timeZone: TIME_ZONE,
    },
  });
  if (ago % 7 !== 0) return;
  const napStart = momentFromLocal(day, '14:00', TIME_ZONE);
  const napEnd = momentFromLocal(day, '14:40', TIME_ZONE);
  if (napEnd > new Date()) return;
  await prisma.sleepRecord.create({
    data: {
      ...owner,
      bedAt: napStart,
      wokeAt: napEnd,
      localDate: new Date(`${day}T00:00:00Z`),
      timeZone: TIME_ZONE,
    },
  });
}

async function addDoses(
  prisma: PrismaClient,
  owner: { clinicId: string; patientId: string },
  scheduledId: string,
  whenNeededId: string,
  day: string,
  now: Date,
) {
  const localDate = new Date(`${day}T00:00:00Z`);
  for (const scheduledTime of ['08:00', '20:00'] as const) {
    const takenAt = momentFromLocal(
      calendarDateOf(day, scheduledTime),
      scheduledTime === '08:00' ? '08:10' : '20:05',
      TIME_ZONE,
    );
    if (takenAt > now) continue;
    const skipped = scheduledTime === '20:00' && day.endsWith('3');
    await prisma.dose.create({
      data: {
        ...owner,
        medicationId: scheduledId,
        localDate,
        scheduledTime,
        status: skipped ? 'SKIPPED' : 'TAKEN',
        takenAt: skipped ? null : takenAt,
        timeZone: TIME_ZONE,
      },
    });
  }
  if (!day.endsWith('6')) return;
  const takenAt = momentFromLocal(day, '16:30', TIME_ZONE);
  if (takenAt > now) return;
  await prisma.dose.create({
    data: {
      ...owner,
      medicationId: whenNeededId,
      localDate,
      scheduledTime: null,
      status: 'TAKEN',
      takenAt,
      timeZone: TIME_ZONE,
    },
  });
}

async function addEntries(
  prisma: PrismaClient,
  owner: { clinicId: string; patientId: string },
  day: string,
  localDate: Date,
  ago: number,
  now: Date,
  headacheId: string,
  fatigueId: string,
  ownSymptomId: string,
) {
  const slots: { time: string; mood: number; note: string | null }[] = [
    { time: '09:15', mood: 2 + (ago % 3), note: NOTES[ago % NOTES.length]! },
  ];
  if (ago % 3 === 0) {
    slots.push({ time: '00:20', mood: 2, note: 'Still awake after midnight.' });
  }
  if (ago % 4 === 0) {
    slots.push({ time: '18:40', mood: 4, note: null });
  }

  for (const slot of slots) {
    const occurredAt = momentFromLocal(
      calendarDateOf(day, slot.time),
      slot.time,
      TIME_ZONE,
    );
    if (occurredAt > now) continue;
    const entry = await prisma.entry.create({
      data: {
        ...owner,
        occurredAt,
        localDate,
        timeZone: TIME_ZONE,
        mood: slot.mood,
        note: slot.note,
      },
    });
    const symptoms =
      slot.time === '09:15'
        ? [
            { symptomId: headacheId, severity: 2 + (ago % 3) },
            ...(ago % 5 === 0
              ? [{ symptomId: ownSymptomId, severity: 2 }]
              : []),
          ]
        : slot.time === '18:40'
          ? [{ symptomId: fatigueId, severity: 2 }]
          : [];
    if (symptoms.length === 0) continue;
    await prisma.entrySymptom.createMany({
      data: symptoms.map((symptom) => ({
        ...owner,
        entryId: entry.id,
        ...symptom,
      })),
    });
  }
}

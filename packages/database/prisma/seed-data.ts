import type { PrismaClient, Role } from '../src/generated/prisma/client';

/**
 * Demo data: two clinics, a doctor at both,
 * patients at one each, and Maya (tests only) at both.
 * There are no passwords: sign in with a magic link sent to the email.
 */

const PEOPLE = {
  haddad: { name: 'Dr Haddad', email: 'haddad@cedar.test' },
  saab: { name: 'Dr Saab', email: 'saab@clinics.test' },
  nour: { name: 'Nour', email: 'nour@harbour.test' },
  rana: { name: 'Rana', email: 'rana@example.test' },
  karim: { name: 'Karim', email: 'karim@example.test' },
  maya: { name: 'Maya', email: 'maya@example.test' },
} as const;

type Person = keyof typeof PEOPLE;

/** The time zone every demo patient lives in. */
export const TIME_ZONE = 'Asia/Beirut';

const DIARY_DAY_START = '04:00';

function zonedParts(moment: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(moment);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)!.value;
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    time: `${value('hour')}:${value('minute')}`,
  };
}

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The diary day of a moment: a time before 04:00 belongs to the day before. */
export function diaryDayOf(moment: Date, timeZone: string): string {
  const { date, time } = zonedParts(moment, timeZone);
  return time < DIARY_DAY_START ? shiftDay(date, -1) : date;
}

/** A diary day as Prisma expects a date column. */
export function localDateOf(moment: Date, timeZone: string): Date {
  return new Date(`${diaryDayOf(moment, timeZone)}T00:00:00Z`);
}

/** The calendar date of a clock time on a diary day. Before 04:00 is the next morning. */
export function calendarDateOf(diaryDay: string, time: string): string {
  return time < DIARY_DAY_START ? shiftDay(diaryDay, 1) : diaryDay;
}

export function shiftDiaryDay(day: string, days: number): string {
  return shiftDay(day, days);
}

/** A local date and time in a zone, as an exact moment. */
export function momentFromLocal(
  date: string,
  time: string,
  timeZone: string,
): Date {
  let utc = Date.parse(`${date}T${time}:00.000Z`);
  for (let i = 0; i < 3; i++) {
    const got = zonedParts(new Date(utc), timeZone);
    const gotMs = Date.parse(`${got.date}T${got.time}:00.000Z`);
    const wantMs = Date.parse(`${date}T${time}:00.000Z`);
    utc += wantMs - gotMs;
  }
  return new Date(utc);
}

export interface SeedResult {
  clinics: { cedar: string; harbour: string };
  users: Record<Person, string>;
  /** Membership IDs, keyed "<person>@<clinic>", e.g. "saab@cedar". */
  m: Record<string, string>;
  entries: Record<string, string>;
}

export async function seedDemoData(prisma: PrismaClient): Promise<SeedResult> {
  const cedar = await prisma.clinic.create({ data: { name: 'Cedar Clinic' } });
  const harbour = await prisma.clinic.create({
    data: { name: 'Harbour Clinic' },
  });
  const clinics = { cedar: cedar.id, harbour: harbour.id };

  const users = {} as Record<Person, string>;
  for (const [key, p] of Object.entries(PEOPLE) as [
    Person,
    (typeof PEOPLE)[Person],
  ][]) {
    const u = await prisma.user.create({ data: { ...p, isConfirmed: true } });
    users[key] = u.id;
  }

  const memberships: [Person, keyof typeof clinics, Role[]][] = [
    ['haddad', 'cedar', ['DOCTOR', 'ADMIN']],
    ['saab', 'cedar', ['DOCTOR']],
    ['saab', 'harbour', ['DOCTOR']],
    ['nour', 'harbour', ['ADMIN']],
    ['rana', 'cedar', ['PATIENT']],
    ['karim', 'harbour', ['PATIENT']],
    ['maya', 'cedar', ['PATIENT']],
    ['maya', 'harbour', ['PATIENT']],
  ];
  const m: Record<string, string> = {};
  for (const [person, clinic, roles] of memberships) {
    const row = await prisma.membership.create({
      data: { userId: users[person], clinicId: clinics[clinic], roles },
    });
    m[`${person}@${clinic}`] = row.id;
  }

  const assignments: [string, string, keyof typeof clinics][] = [
    ['saab@cedar', 'rana@cedar', 'cedar'],
    ['saab@harbour', 'karim@harbour', 'harbour'],
    ['saab@cedar', 'maya@cedar', 'cedar'],
    ['saab@harbour', 'maya@harbour', 'harbour'],
  ];
  for (const [doctor, patient, clinic] of assignments) {
    await prisma.careAssignment.create({
      data: {
        clinicId: clinics[clinic],
        doctorId: m[doctor]!,
        patientId: m[patient]!,
      },
    });
  }

  const entryRows: [string, string, keyof typeof clinics, string][] = [
    ['rana-1', 'rana@cedar', 'cedar', 'Slept badly, headache since lunch.'],
    ['karim-1', 'karim@harbour', 'harbour', 'Knee pain after the stairs.'],
    [
      'maya-cedar-1',
      'maya@cedar',
      'cedar',
      'Migraine follow-up: two attacks this week.',
    ],
    [
      'maya-harbour-1',
      'maya@harbour',
      'harbour',
      'Physio exercises done, shoulder better.',
    ],
  ];
  const entries: Record<string, string> = {};
  const now = new Date();
  for (const [key, patient, clinic, note] of entryRows) {
    const e = await prisma.entry.create({
      data: {
        clinicId: clinics[clinic],
        patientId: m[patient]!,
        occurredAt: now,
        localDate: localDateOf(now, TIME_ZONE),
        timeZone: TIME_ZONE,
        note,
      },
    });
    entries[key] = e.id;
  }

  return { clinics, users, m, entries };
}

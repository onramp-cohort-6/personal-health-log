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
const TIME_ZONE = 'Asia/Beirut';

/** The calendar day of a moment in a time zone, as Prisma expects a date column. */
function localDateOf(moment: Date, timeZone: string): Date {
  // en-CA writes dates as YYYY-MM-DD
  const day = new Intl.DateTimeFormat('en-CA', { timeZone }).format(moment);
  return new Date(`${day}T00:00:00Z`);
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

  const assignments: [string, string, keyof typeof clinics, boolean][] = [
    ['saab@cedar', 'rana@cedar', 'cedar', false],
    ['saab@harbour', 'karim@harbour', 'harbour', true],
    ['saab@cedar', 'maya@cedar', 'cedar', true],
    ['saab@harbour', 'maya@harbour', 'harbour', true],
  ];
  for (const [doctor, patient, clinic, sharesEntries] of assignments) {
    await prisma.careAssignment.create({
      data: {
        clinicId: clinics[clinic],
        doctorId: m[doctor]!,
        patientId: m[patient]!,
        sharesEntries,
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

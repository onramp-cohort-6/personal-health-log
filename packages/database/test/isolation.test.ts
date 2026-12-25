import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Prisma, type Role } from '../src/generated/prisma/client';
import { prisma as basePrisma } from '../src/client';
import { scopeFilter, scopedClient } from '../src/tenancy/scoped-client';
import { runWithScope, ScopeError } from '../src/tenancy/scope';
import { findActiveMembership } from '../src/tenancy/auth-lookups';
import { resetAndSeed } from './reset';
import type { SeedResult } from '../prisma/seed-data';

const db = scopedClient(basePrisma);

let s: SeedResult;

beforeEach(async () => {
  s = await resetAndSeed();
});

afterAll(async () => {
  await basePrisma.$disconnect();
});

type Person = keyof SeedResult['users'];
type ClinicKey = keyof SeedResult['clinics'];

/**
 * Act as a person at a clinic, the way the API will: look up the active
 * membership (as clinic resolution does) and run `fn` inside that scope.
 */
async function as<T>(
  person: Person,
  clinic: ClinicKey,
  fn: () => Promise<T>,
): Promise<T> {
  const membership = await findActiveMembership(
    basePrisma,
    s.users[person],
    s.clinics[clinic],
  );
  if (!membership)
    throw new Error(`${person} has no active membership at ${clinic}`);
  return runWithScope(
    {
      clinicId: membership.clinicId,
      membershipId: membership.membershipId,
      roles: membership.roles,
    },
    fn,
  );
}

const notes = (rows: { note: string | null }[]) =>
  rows.map((r) => r.note).sort();

/** The day and zone every diary row needs. */
const TODAY = {
  localDate: new Date('2026-12-25T00:00:00Z'),
  timeZone: 'Asia/Beirut',
};

describe('patients', () => {
  it('see only their own entries', async () => {
    const rows = await as('rana', 'cedar', () => db.entry.findMany());
    expect(notes(rows)).toEqual(['Slept badly, headache since lunch.']);
  });

  it('create entries owned by themselves in the active clinic', async () => {
    const created = await as('rana', 'cedar', () =>
      db.entry.create({
        data: {
          note: 'Better today.',
          occurredAt: new Date(),
          ...TODAY,
        } as any,
      }),
    );
    expect(created.patientId).toBe(s.m['rana@cedar']);
    expect(created.clinicId).toBe(s.clinics.cedar);
  });

  it("cannot read another patient's entry by ID", async () => {
    const row = await as('maya', 'cedar', () =>
      db.entry.findUnique({ where: { id: s.entries['rana-1']! } }),
    );
    expect(row).toBeNull();
  });

  it('at two clinics keep two separate diaries', async () => {
    const atCedar = await as('maya', 'cedar', () => db.entry.findMany());
    const atHarbour = await as('maya', 'harbour', () => db.entry.findMany());
    expect(notes(atCedar)).toEqual([
      'Migraine follow-up: two attacks this week.',
    ]);
    expect(notes(atHarbour)).toEqual([
      'Physio exercises done, shoulder better.',
    ]);
  });
});

describe('doctors', () => {
  it("cannot read an assigned patient's entries until the patient shares", async () => {
    const before = await as('saab', 'cedar', () =>
      db.entry.findMany({ where: { patientId: s.m['rana@cedar'] } }),
    );
    expect(before).toEqual([]);

    // Rana turns sharing on for Dr Saab.
    await as('rana', 'cedar', () =>
      db.careAssignment.updateMany({
        where: { patientId: s.m['rana@cedar'], doctorId: s.m['saab@cedar'] },
        data: { sharesEntries: true },
      }),
    );

    const after = await as('saab', 'cedar', () =>
      db.entry.findMany({ where: { patientId: s.m['rana@cedar'] } }),
    );
    expect(notes(after)).toEqual(['Slept badly, headache since lunch.']);
  });

  it('who are not assigned see nothing, even in the same clinic', async () => {
    const rows = await as('haddad', 'cedar', () => db.entry.findMany());
    expect(rows).toEqual([]);
  });

  it('at two clinics see one clinic at a time', async () => {
    const atHarbour = await as('saab', 'harbour', () => db.entry.findMany());
    expect(notes(atHarbour)).toEqual([
      'Knee pain after the stairs.',
      'Physio exercises done, shoulder better.',
    ]);

    // Maya's Cedar entry is shared with Dr Saab at Cedar, but not visible from Harbour.
    const crossClinic = await as('saab', 'harbour', () =>
      db.entry.findUnique({ where: { id: s.entries['maya-cedar-1']! } }),
    );
    expect(crossClinic).toBeNull();
  });

  it('cannot change entries, even shared ones (not found, so the API answers 404)', async () => {
    const attempt = as('saab', 'harbour', () =>
      db.entry.update({
        where: { id: s.entries['karim-1']! },
        data: { note: 'edited' },
      }),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'P2025' });
  });
});

describe('admins', () => {
  it('never read entries', async () => {
    const rows = await as('nour', 'harbour', () => db.entry.findMany());
    expect(rows).toEqual([]);
  });
});

describe('removed members', () => {
  it('lose access to that clinic only', async () => {
    await basePrisma.membership.update({
      where: { id: s.m['saab@cedar']! },
      data: { removedAt: new Date() },
    });
    expect(
      await findActiveMembership(basePrisma, s.users.saab, s.clinics.cedar),
    ).toBeNull();
    expect(
      await findActiveMembership(basePrisma, s.users.saab, s.clinics.harbour),
    ).not.toBeNull();
  });
});

describe('the database itself', () => {
  it('refuses an assignment that links two clinics', async () => {
    const attempt = basePrisma.careAssignment.create({
      data: {
        clinicId: s.clinics.cedar,
        doctorId: s.m['saab@harbour']!, // Dr Saab's Harbour membership
        patientId: s.m['rana@cedar']!,
      },
    });
    await expect(attempt).rejects.toBeInstanceOf(
      Prisma.PrismaClientKnownRequestError,
    );
  });
});

describe('the scoped client', () => {
  it('refuses to query clinic data without a scope', async () => {
    await expect(db.entry.findMany()).rejects.toBeInstanceOf(ScopeError);
  });

  it('refuses a clinicId that differs from the active clinic', async () => {
    const attempt = as('rana', 'cedar', () =>
      db.entry.create({
        data: {
          clinicId: s.clinics.harbour,
          note: 'x',
          occurredAt: new Date(),
          ...TODAY,
        } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });
});

describe('membership role rules', () => {
  const setRoles = (roles: Role[]) =>
    basePrisma.membership.update({
      where: { id: s.m['saab@cedar']! },
      data: { roles },
    });

  it.each<[string, Role[]]>([
    ['a doctor who is also a patient', ['DOCTOR', 'PATIENT']],
    ['an admin who is also a patient', ['ADMIN', 'PATIENT']],
    ['no roles', []],
    ['a repeated role', ['DOCTOR', 'DOCTOR']],
  ])('refuses %s', async (_label, roles) => {
    await expect(setRoles(roles)).rejects.toThrow();
  });

  it('accepts a doctor who is also an admin', async () => {
    await expect(setRoles(['DOCTOR', 'ADMIN'])).resolves.toBeDefined();
  });
});

describe('updates through the scoped client', () => {
  it('cannot move an entry to another clinic', async () => {
    const attempt = as('rana', 'cedar', () =>
      db.entry.update({
        where: { id: s.entries['rana-1']! },
        data: {
          clinicId: s.clinics.harbour,
          patientId: s.m['karim@harbour']!,
        } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('cannot give an entry to another patient', async () => {
    const attempt = as('rana', 'cedar', () =>
      db.entry.update({
        where: { id: s.entries['rana-1']! },
        data: { patient: { connect: { id: s.m['maya@cedar']! } } } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('still allows editing a note', async () => {
    const row = await as('rana', 'cedar', () =>
      db.entry.update({
        where: { id: s.entries['rana-1']! },
        data: { note: 'edited' },
      }),
    );
    expect(row.note).toBe('edited');
  });

  it('does not let a doctor turn on sharing', async () => {
    const result = await as('saab', 'cedar', () =>
      db.careAssignment.updateMany({
        where: { patientId: s.m['rana@cedar'] },
        data: { sharesEntries: true },
      }),
    );
    expect(result.count).toBe(0);

    const rows = await as('saab', 'cedar', () =>
      db.entry.findMany({ where: { patientId: s.m['rana@cedar'] } }),
    );
    expect(rows).toEqual([]);
  });
});

describe('creating and ending care assignments', () => {
  it('lets an admin end an assignment', async () => {
    const result = await as('nour', 'harbour', () =>
      db.careAssignment.deleteMany({
        where: { patientId: s.m['karim@harbour'] },
      }),
    );
    expect(result.count).toBeGreaterThan(0);
  });

  it('does not let a patient end an assignment', async () => {
    const result = await as('rana', 'cedar', () =>
      db.careAssignment.deleteMany({
        where: { patientId: s.m['rana@cedar'] },
      }),
    );
    expect(result.count).toBe(0);
  });

  it('does not let a doctor end an assignment', async () => {
    const result = await as('saab', 'cedar', () =>
      db.careAssignment.deleteMany({
        where: { patientId: s.m['rana@cedar'] },
      }),
    );
    expect(result.count).toBe(0);

    const left = await basePrisma.careAssignment.count({
      where: { doctorId: s.m['saab@cedar'], patientId: s.m['rana@cedar'] },
    });
    expect(left).toBe(1);
  });

  it('does not let a doctor create an assignment', async () => {
    const attempt = as('saab', 'cedar', () =>
      db.careAssignment.create({
        data: {
          doctorId: s.m['saab@cedar']!,
          patientId: s.m['maya@cedar']!,
          sharesEntries: true,
        } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('lets an admin create an assignment, unshared only', async () => {
    const shared = as('haddad', 'cedar', () =>
      db.careAssignment.create({
        data: {
          doctorId: s.m['haddad@cedar']!,
          patientId: s.m['rana@cedar']!,
          sharesEntries: true,
        } as any,
      }),
    );
    await expect(shared).rejects.toBeInstanceOf(ScopeError);

    const row = await as('haddad', 'cedar', () =>
      db.careAssignment.create({
        data: {
          doctorId: s.m['haddad@cedar']!,
          patientId: s.m['rana@cedar']!,
        } as any,
      }),
    );
    expect(row.sharesEntries).toBe(false);
  });
});

describe('changing memberships', () => {
  it('does not let a doctor remove a patient', async () => {
    const result = await as('saab', 'cedar', () =>
      db.membership.updateMany({
        where: { id: s.m['rana@cedar'] },
        data: { removedAt: new Date() },
      }),
    );
    expect(result.count).toBe(0);
    expect(
      await findActiveMembership(basePrisma, s.users.rana, s.clinics.cedar),
    ).not.toBeNull();
  });

  it('does not let a patient change their own roles', async () => {
    const result = await as('rana', 'cedar', () =>
      db.membership.updateMany({
        where: { id: s.m['rana@cedar'] },
        data: { roles: ['DOCTOR'] },
      }),
    );
    expect(result.count).toBe(0);
  });

  it('does not let a non-admin add a member', async () => {
    const attempt = as('saab', 'cedar', () =>
      db.membership.create({
        data: { userId: s.users.karim, roles: ['PATIENT'] } as any,
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('lets an admin remove a member', async () => {
    const result = await as('nour', 'harbour', () =>
      db.membership.updateMany({
        where: { id: s.m['karim@harbour'] },
        data: { removedAt: new Date() },
      }),
    );
    expect(result.count).toBe(1);
  });
});

describe('nested relations', () => {
  it('cannot reach entries through a membership', async () => {
    const attempt = as('haddad', 'cedar', () =>
      db.membership.findUnique({
        where: { id: s.m['rana@cedar']! },
        select: { entries: { select: { note: true } } },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('cannot reach entries through a clinic', async () => {
    const attempt = as('haddad', 'cedar', () =>
      db.clinic.findUnique({
        where: { id: s.clinics.cedar },
        include: { entries: true },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it("cannot reach other entries through an entry's patient", async () => {
    const attempt = as('rana', 'cedar', () =>
      db.entry.findMany({
        include: { patient: { include: { entries: true } } },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('sees only the active clinic', async () => {
    const other = await as('rana', 'cedar', () =>
      db.clinic.findUnique({ where: { id: s.clinics.harbour } }),
    );
    expect(other).toBeNull();
  });

  it('still allows other nested reads', async () => {
    const rows = await as('saab', 'cedar', () =>
      db.careAssignment.findMany({
        where: { doctorId: s.m['saab@cedar'] },
        select: { patient: { select: { user: { select: { name: true } } } } },
      }),
    );
    expect(rows.map((r) => r.patient.user.name).sort()).toEqual([
      'Maya',
      'Rana',
    ]);
  });
});

describe('models and relations outside the clinic rules', () => {
  it('refuses users, sessions and sign-in links', async () => {
    await expect(
      as('rana', 'cedar', () => db.user.findMany()),
    ).rejects.toBeInstanceOf(ScopeError);
    await expect(
      as('rana', 'cedar', () =>
        db.user.updateMany({
          where: { id: s.users.karim },
          data: { email: 'attacker@example.test' },
        }),
      ),
    ).rejects.toBeInstanceOf(ScopeError);
    await expect(
      as('rana', 'cedar', () => db.session.findMany()),
    ).rejects.toBeInstanceOf(ScopeError);
  });

  it("cannot see a member's other clinics", async () => {
    const attempt = as('saab', 'cedar', () =>
      db.membership.findMany({
        where: { id: s.m['maya@cedar'] },
        select: {
          user: { select: { memberships: { select: { clinicId: true } } } },
        },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('cannot list clinic members through the clinic', async () => {
    const attempt = as('rana', 'cedar', () =>
      db.clinic.findUnique({
        where: { id: s.clinics.cedar },
        select: { memberships: { select: { userId: true } } },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it("cannot see a doctor's other patients through an assignment", async () => {
    const attempt = as('rana', 'cedar', () =>
      db.careAssignment.findMany({
        where: { patientId: s.m['rana@cedar'] },
        select: {
          doctor: {
            select: { doctorAssignments: { select: { patientId: true } } },
          },
        },
      }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });
});

describe('member lists', () => {
  it('patients see themselves and their doctors', async () => {
    const rows = await as('rana', 'cedar', () => db.membership.findMany());
    expect(rows.map((r) => r.id).sort()).toEqual(
      [s.m['rana@cedar'], s.m['saab@cedar']].sort(),
    );
  });

  it('doctors see themselves and their patients', async () => {
    const rows = await as('saab', 'cedar', () => db.membership.findMany());
    expect(rows.map((r) => r.id).sort()).toEqual(
      [s.m['saab@cedar'], s.m['rana@cedar'], s.m['maya@cedar']].sort(),
    );
  });

  it('doctors do not see removed patients', async () => {
    await basePrisma.membership.update({
      where: { id: s.m['rana@cedar']! },
      data: { removedAt: new Date() },
    });
    const rows = await as('saab', 'cedar', () => db.membership.findMany());
    expect(rows.map((r) => r.id)).not.toContain(s.m['rana@cedar']);
  });

  it('admins see the whole clinic', async () => {
    const rows = await as('nour', 'harbour', () => db.membership.findMany());
    expect(rows).toHaveLength(4); // Saab, Nour, Karim, Maya
  });

  // Checks the `patient: { removedAt: null }` line in careAssignmentFilter.
  // If that line is ever removed, delete this test too: it would then fail.
  it('doctors do not see assignments of removed patients', async () => {
    await basePrisma.membership.update({
      where: { id: s.m['rana@cedar']! },
      data: { removedAt: new Date() },
    });
    const rows = await as('saab', 'cedar', () => db.careAssignment.findMany());
    const patients = rows.map((r) => r.patientId);
    expect(patients).not.toContain(s.m['rana@cedar']);
    expect(patients).toContain(s.m['maya@cedar']);
  });

  it('patients see only their own assignments', async () => {
    const rows = await as('maya', 'cedar', () => db.careAssignment.findMany());
    expect(rows.every((r) => r.patientId === s.m['maya@cedar'])).toBe(true);
  });
});

describe('raw SQL and models without a rule', () => {
  it('refuses every raw query method, with or without a scope', async () => {
    const attempts = [
      () => db.$queryRaw`SELECT count(*) FROM entries`,
      () => db.$queryRawUnsafe('SELECT count(*) FROM entries'),
      () => db.$executeRaw`UPDATE entries SET note = 'x'`,
      () => db.$executeRawUnsafe("UPDATE entries SET note = 'x'"),
    ];
    for (const attempt of attempts) {
      await expect(attempt()).rejects.toBeInstanceOf(ScopeError);
      await expect(as('nour', 'harbour', attempt)).rejects.toBeInstanceOf(
        ScopeError,
      );
    }
  });

  it('refuses raw SQL inside a transaction', async () => {
    const attempt = as('nour', 'harbour', () =>
      db.$transaction((tx) => tx.$queryRaw`SELECT count(*) FROM memberships`),
    );
    await expect(attempt).rejects.toBeInstanceOf(ScopeError);
  });

  it('refuses a clinic model that has no access rule', () => {
    const scope = {
      clinicId: s.clinics.cedar,
      membershipId: s.m['haddad@cedar']!,
      roles: ['ADMIN' as const],
    };
    expect(() => scopeFilter('Unlisted', 'findMany', scope)).toThrow(
      /no access rule/,
    );
  });
});

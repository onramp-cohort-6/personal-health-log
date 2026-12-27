import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeedResult } from '../prisma/seed-data';
import { prisma } from '../src/client';
import { runWithScope, ScopeError } from '../src/tenancy/scope';
import { scopedClient } from '../src/tenancy/scoped-client';
import { resetAndSeed } from './reset';

const db = scopedClient(prisma);
let s: SeedResult;

beforeEach(async () => {
  s = await resetAndSeed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('emails', () => {
  it('are refused in uppercase by the database itself', async () => {
    await expect(
      prisma.user.create({
        data: { name: 'Rana', email: 'Rana.Two@example.test' },
      }),
    ).rejects.toThrow('users_email_lowercase');
    expect(await prisma.user.count()).toBe(Object.keys(s.users).length);
  });
});

/** Act as someone at a clinic, as the API's guard does. */
async function as<T>(who: string, fn: () => Promise<T>): Promise<T> {
  const { clinicId, id, roles } = await prisma.membership.findUniqueOrThrow({
    where: { id: s.m[who] },
  });
  return runWithScope({ clinicId, membershipId: id, roles }, fn);
}

/** A saved invitation from `from`, which also decides the clinic. */
async function invite(from: string, email: string, more = {}) {
  const { clinicId, id } = await prisma.membership.findUniqueOrThrow({
    where: { id: s.m[from] },
  });
  return prisma.invitation.create({
    data: {
      clinicId,
      invitedById: id,
      email,
      roles: ['PATIENT'],
      tokenHash: `hash of ${from} ${email}`,
      expiresAt: new Date(Date.now() + 60_000),
      ...more,
    },
  });
}

describe('invitations', () => {
  // Uneven numbers, so a missing clinic filter gives a wrong count
  beforeEach(async () => {
    await invite('haddad@cedar', 'one@example.test');
    await invite('haddad@cedar', 'two@example.test');
    await invite('nour@harbour', 'one@example.test');
  });

  it('are seen by admins of their clinic only', async () => {
    const count = () => db.invitation.count();
    expect(await as('haddad@cedar', count)).toBe(2);
    expect(await as('nour@harbour', count)).toBe(1);
    expect(await as('saab@cedar', count)).toBe(0);
    expect(await as('rana@cedar', count)).toBe(0);
  });

  it('can be created and cancelled by admins only', async () => {
    const data = {
      clinicId: s.clinics.cedar,
      invitedById: s.m['saab@cedar']!,
      email: 'three@example.test',
      roles: ['PATIENT' as const],
      tokenHash: 'hash',
      expiresAt: new Date(),
    };
    await expect(
      as('saab@cedar', () => db.invitation.create({ data })),
    ).rejects.toThrow(ScopeError);

    const all = () => db.invitation.deleteMany();
    expect((await as('saab@cedar', all)).count).toBe(0);
    expect((await as('haddad@cedar', all)).count).toBe(2);
    expect(await prisma.invitation.count()).toBe(1);
  });

  it('cannot be moved to another email or read through a relation', async () => {
    await expect(
      as('haddad@cedar', () =>
        db.invitation.updateMany({ data: { email: 'me@example.test' } }),
      ),
    ).rejects.toThrow('Invitation.email cannot be changed');
    await expect(
      as('haddad@cedar', () =>
        db.membership.findMany({ include: { sentInvitations: true } }),
      ),
    ).rejects.toThrow(ScopeError);
  });

  it('are refused by the database with bad data', async () => {
    const refused = (email: string, more: object) =>
      expect(invite('haddad@cedar', email, more)).rejects;
    await refused('Big@example.test', {}).toThrow(
      'invitations_email_lowercase',
    );
    await refused('x@example.test', { roles: ['PATIENT', 'DOCTOR'] }).toThrow(
      'invitations_roles_valid',
    );
    await refused('x@example.test', { roles: [] }).toThrow(
      'invitations_roles_valid',
    );
    // The inviter must belong to the same clinic
    await refused('x@example.test', {
      invitedById: s.m['nour@harbour'],
    }).toThrow();
    // One invitation per clinic and email
    await refused('one@example.test', { tokenHash: 'other' }).toThrow();
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeedResult } from '../prisma/seed-data';
import { prisma } from '../src/client';
import type { Role } from '../src/generated/prisma/client';
import {
  acceptInvitation,
  previewInvitation,
} from '../src/tenancy/accept-invitation';
import { resetAndSeed } from './reset';

const TOKEN = 'hash of the token';
let s: SeedResult;

beforeEach(async () => {
  s = await resetAndSeed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Nour invites someone to Harbour. */
const invite = (email: string, roles: Role[], more = {}) =>
  prisma.invitation.create({
    data: {
      clinicId: s.clinics.harbour,
      invitedById: s.m['nour@harbour']!,
      email,
      roles,
      tokenHash: TOKEN,
      expiresAt: new Date(Date.now() + 60_000),
      ...more,
    },
  });

/** Accept as someone from the demo data. */
async function acceptAs(person: keyof SeedResult['users']) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: s.users[person] },
  });
  return acceptInvitation(prisma, TOKEN, { user });
}

const atHarbour = (userId: string) =>
  prisma.membership.findUnique({
    where: { clinicId_userId: { clinicId: s.clinics.harbour, userId } },
  });

const remove = (membership: string) =>
  prisma.membership.update({
    where: { id: s.m[membership] },
    data: { removedAt: new Date() },
  });

describe('a new person', () => {
  it('gets a confirmed account and the invited roles, once', async () => {
    await invite('lina@olive.test', ['DOCTOR', 'ADMIN']);
    const { userId, membership } = await acceptInvitation(prisma, TOKEN, {
      newName: 'Lina',
    });

    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({
      name: 'Lina',
      email: 'lina@olive.test',
      isConfirmed: true,
    });
    expect(membership).toMatchObject({
      roles: ['DOCTOR', 'ADMIN'],
      clinic: { name: 'Harbour Clinic' },
    });
    expect(await prisma.activityEvent.findMany()).toMatchObject([
      {
        clinicId: s.clinics.harbour,
        actorId: membership.id,
        action: 'MEMBER_JOINED',
        roles: ['DOCTOR', 'ADMIN'],
      },
    ]);
    await expect(
      acceptInvitation(prisma, TOKEN, { newName: 'Lina' }),
    ).rejects.toMatchObject({ code: 'bad-link' });
  });

  it('cannot open an existing account, and the link stays usable', async () => {
    await invite('rana@example.test', ['PATIENT']);
    await expect(
      acceptInvitation(prisma, TOKEN, { newName: 'Not Rana' }),
    ).rejects.toMatchObject({ code: 'account-exists' });

    await acceptAs('rana');
    expect(await atHarbour(s.users.rana)).toMatchObject({ roles: ['PATIENT'] });
  });
});

describe('someone with an account', () => {
  it('must be the person who was invited', async () => {
    await invite('rana@example.test', ['PATIENT']);
    await expect(acceptAs('haddad')).rejects.toMatchObject({
      code: 'wrong-email',
    });
  });

  it('keeps their roles and gains the new one', async () => {
    await invite('saab@clinics.test', ['ADMIN']);
    const { membership } = await acceptAs('saab');
    expect(membership.roles).toEqual(['DOCTOR', 'ADMIN']);
  });

  it('cannot become staff while a patient, or the reverse', async () => {
    await invite('karim@example.test', ['DOCTOR']);
    await expect(acceptAs('karim')).rejects.toMatchObject({
      code: 'role-conflict',
    });
    expect(await atHarbour(s.users.karim)).toMatchObject({
      roles: ['PATIENT'],
    });
    expect(await prisma.activityEvent.count()).toBe(0);
  });

  it('ends up with one membership after two accepts at once', async () => {
    await invite('rana@example.test', ['PATIENT']);
    const results = await Promise.allSettled([
      acceptAs('rana'),
      acceptAs('rana'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(
      await prisma.membership.count({
        where: { userId: s.users.rana, clinicId: s.clinics.harbour },
      }),
    ).toBe(1);
  });
});

describe('someone who was removed', () => {
  it('comes back with only the invited roles', async () => {
    await remove('nour@harbour'); // was an admin
    await invite('nour@harbour.test', ['DOCTOR']);
    await acceptAs('nour');
    expect(await atHarbour(s.users.nour)).toMatchObject({
      roles: ['DOCTOR'],
      removedAt: null,
    });
  });

  it('cannot come back with an invitation from before that', async () => {
    const sentAt = new Date(Date.now() - 1000);
    await invite('saab@clinics.test', ['ADMIN'], { updatedAt: sentAt });
    await remove('saab@harbour');
    await expect(acceptAs('saab')).rejects.toMatchObject({ code: 'bad-link' });
    const membership = await atHarbour(s.users.saab);
    expect(membership!.removedAt).not.toBeNull();
  });

  it('finds their diary again as a patient, and cannot return as staff', async () => {
    await remove('karim@harbour');
    const { id } = await invite('karim@example.test', ['DOCTOR']);
    await expect(acceptAs('karim')).rejects.toMatchObject({
      code: 'role-conflict',
    });

    await prisma.invitation.update({
      where: { id },
      data: { roles: ['PATIENT'] },
    });
    await acceptAs('karim');
    const membership = await atHarbour(s.users.karim);
    expect(membership).toMatchObject({ id: s.m['karim@harbour'] });
    expect(
      await prisma.entry.count({ where: { patientId: membership!.id } }),
    ).toBeGreaterThan(0);
  });

  it('cannot return as a patient after being staff', async () => {
    await remove('nour@harbour');
    await invite('nour@harbour.test', ['PATIENT']);
    await expect(acceptAs('nour')).rejects.toMatchObject({
      code: 'role-conflict',
    });
  });
});

describe('a link', () => {
  it('shows the clinic, the roles and whether to sign in', async () => {
    await invite('rana@example.test', ['PATIENT']);
    expect(await previewInvitation(prisma, TOKEN)).toEqual({
      clinicName: 'Harbour Clinic',
      email: 'rana@example.test',
      roles: ['PATIENT'],
      hasAccount: true,
    });
  });

  it('does not work once expired, or when unknown', async () => {
    await invite('rana@example.test', ['PATIENT'], { expiresAt: new Date(0) });
    const badLink = { code: 'bad-link' };
    await expect(previewInvitation(prisma, TOKEN)).rejects.toMatchObject(
      badLink,
    );
    await expect(acceptAs('rana')).rejects.toMatchObject(badLink);
    await expect(previewInvitation(prisma, 'other')).rejects.toMatchObject(
      badLink,
    );
  });
});

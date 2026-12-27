import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeedResult } from '../prisma/seed-data';
import { prisma } from '../src/client';
import { runWithScope, ScopeError } from '../src/tenancy/scope';
import { scopedClient } from '../src/tenancy/scoped-client';
import { resetAndSeed } from './reset';

const db = scopedClient(prisma);
let s: SeedResult;

/** Act as someone at a clinic, as the API's guard does. */
async function as<T>(who: string, fn: () => Promise<T>): Promise<T> {
  const { clinicId, id, roles } = await prisma.membership.findUniqueOrThrow({
    where: { id: s.m[who] },
  });
  return runWithScope({ clinicId, membershipId: id, roles }, fn);
}

/** An invitation that `actor` sent, as the plain client would save it. */
const sent = (clinicId: string, actor: string, more = {}) => ({
  clinicId,
  actorId: s.m[actor]!,
  action: 'INVITATION_SENT' as const,
  email: 'lina@olive.test',
  roles: ['PATIENT' as const],
  ...more,
});

// Uneven numbers, so a missing clinic filter gives a wrong count
beforeEach(async () => {
  s = await resetAndSeed();
  const { cedar, harbour } = s.clinics;
  await prisma.activityEvent.createMany({
    data: [
      sent(cedar, 'haddad@cedar'),
      sent(cedar, 'haddad@cedar'),
      sent(harbour, 'nour@harbour'),
    ],
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the record of what happened', () => {
  it('is seen by admins of their clinic only', async () => {
    const count = () => db.activityEvent.count();
    expect(await as('haddad@cedar', count)).toBe(2);
    expect(await as('nour@harbour', count)).toBe(1);
    expect(await as('saab@cedar', count)).toBe(0);
    expect(await as('rana@cedar', count)).toBe(0);
  });

  it('gets new rows from admins, in their own name', async () => {
    const { cedar } = s.clinics;
    const add = (who: string, actor: string) =>
      as(who, () =>
        db.activityEvent.create({
          data: sent(cedar, actor),
          select: { id: true },
        }),
      );
    await add('haddad@cedar', 'haddad@cedar');
    await expect(add('haddad@cedar', 'saab@cedar')).rejects.toThrow(ScopeError);
    await expect(add('saab@cedar', 'saab@cedar')).rejects.toThrow(ScopeError);
    await expect(add('nour@harbour', 'nour@harbour')).rejects.toThrow(
      ScopeError,
    );
  });

  it('cannot be changed, deleted or read through a relation', async () => {
    await as('haddad@cedar', async () => {
      const change = { data: { email: 'other@example.test' } };
      expect((await db.activityEvent.updateMany(change)).count).toBe(0);
      expect((await db.activityEvent.deleteMany()).count).toBe(0);
      await expect(
        db.membership.findMany({ include: { activityEvents: true } }),
      ).rejects.toThrow(ScopeError);
    });
    expect(await prisma.activityEvent.count()).toBe(3);
  });

  it('is refused by the database with details that do not fit', async () => {
    const { cedar } = s.clinics;
    const refused = (more: object) =>
      expect(
        prisma.activityEvent.create({
          data: sent(cedar, 'haddad@cedar', more),
        }),
      ).rejects;
    const rule = 'activity_events_details_match';
    await refused({ email: null }).toThrow(rule);
    await refused({ action: 'MEMBER_JOINED' }).toThrow(rule);
    await refused({ action: 'DOCTOR_ASSIGNED', email: null }).toThrow(rule);
    await refused({ patientId: s.m['rana@cedar'] }).toThrow(rule);
    // Everyone in a row belongs to the same clinic
    await refused({ actorId: s.m['nour@harbour'] }).toThrow();
  });
});

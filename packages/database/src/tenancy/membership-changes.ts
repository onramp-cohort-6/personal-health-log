import type { Prisma, Role } from '../generated/prisma/client';
import { MembershipError } from './membership-error';

/**
 * Changes to who belongs to a clinic, and as what. They take a plain
 * transaction, not the scoped client: they need a lock, which is raw SQL, and
 * joining happens before the person has a clinic. So every query here must
 * name its clinicId.
 */
type Tx = Prisma.TransactionClient;

/**
 * Makes other changes to this clinic's members wait until this transaction
 * ends. Every change to roles or removal takes it first, so two at the same
 * moment cannot both pass a check that only one should. NO KEY leaves inserts
 * that refer to the clinic, such as a new entry, free to go on.
 */
export async function lockClinic(tx: Tx, clinicId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM clinics WHERE id = ${clinicId}::uuid FOR NO KEY UPDATE`;
}

const isPatient = (roles: Role[]) => roles.includes('PATIENT');

/** What every function here returns: a membership as the clinic picker shows it. */
const MEMBERSHIP_FIELDS = {
  id: true,
  roles: true,
  clinic: { select: { id: true, name: true } },
} as const;

/** Gives a member exactly `roles`, and ends the assignments a doctor loses. */
async function setRoles(
  tx: Tx,
  { id, clinicId }: { id: string; clinicId: string },
  roles: Role[],
) {
  if (!roles.includes('DOCTOR')) {
    await tx.careAssignment.deleteMany({ where: { clinicId, doctorId: id } });
  }
  return tx.membership.update({
    where: { id },
    data: { roles, removedAt: null },
    select: MEMBERSHIP_FIELDS,
  });
}

/** Adds someone to a clinic, or adds the invited roles to what they have. */
export async function joinClinic(
  tx: Tx,
  {
    clinicId,
    userId,
    roles,
    sentAt,
  }: { clinicId: string; userId: string; roles: Role[]; sentAt: Date },
) {
  await lockClinic(tx, clinicId);
  const member = await tx.membership.findUnique({
    where: { clinicId_userId: { clinicId, userId } },
  });
  if (!member) {
    return tx.membership.create({
      data: { clinicId, userId, roles },
      select: MEMBERSHIP_FIELDS,
    });
  }
  // An invitation from before someone was removed must not bring them back
  if (member.removedAt && member.removedAt > sentAt) {
    throw new MembershipError('bad-link');
  }
  // Also for someone who was removed. A patient who became staff would leave
  // behind a diary that nobody can open
  if (isPatient(member.roles) !== isPatient(roles)) {
    throw new MembershipError('role-conflict');
  }
  // Someone who was removed gets only the invited roles: adding to the old
  // ones could quietly make them an admin again
  const before = member.removedAt ? [] : member.roles;
  return setRoles(tx, member, [...new Set([...before, ...roles])]);
}

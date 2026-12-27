import type { PrismaClient } from '../generated/prisma/client';
import { joinClinic } from './membership-changes';
import { MembershipError } from './membership-error';

/**
 * Opening and accepting an invitation. Both run before the person belongs to
 * the clinic, so they take the plain client. The token's hash is what gives
 * access, and it names one invitation.
 */

/** Matches an invitation whose link still works. */
const usable = (tokenHash: string) => ({
  tokenHash,
  acceptedAt: null,
  expiresAt: { gt: new Date() },
});

/** What the invitation page shows to whoever holds the link. */
export async function previewInvitation(
  prisma: PrismaClient,
  tokenHash: string,
) {
  const invitation = await prisma.invitation.findFirst({
    where: usable(tokenHash),
    select: { email: true, roles: true, clinic: { select: { name: true } } },
  });
  if (!invitation) throw new MembershipError('bad-link');
  const { clinic, ...rest } = invitation;
  const account = await prisma.user.findUnique({
    where: { email: rest.email },
    select: { id: true },
  });
  return { ...rest, clinicName: clinic.name, hasAccount: account !== null };
}

/**
 * Accepts an invitation, as the signed-in user or as a new person who gives
 * their name. Everything is saved together or not at all, so a refusal leaves
 * the invitation usable.
 *
 * A new person's email counts as confirmed, because the link reached it. An
 * existing account is never opened this way: the link lasts for days, and a
 * forwarded email would let someone else in.
 */
export async function acceptInvitation(
  prisma: PrismaClient,
  tokenHash: string,
  by: { user: { id: string; email: string } } | { newName: string },
) {
  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findFirst({
      where: usable(tokenHash),
      select: { clinicId: true, email: true, roles: true, updatedAt: true },
    });
    // Claim it. The conditions make this safe against a double click: the
    // second one waits, then matches nothing.
    const claimed = await tx.invitation.updateMany({
      where: usable(tokenHash),
      data: { acceptedAt: new Date() },
    });
    if (!invitation || claimed.count === 0) {
      throw new MembershipError('bad-link');
    }
    // updatedAt changes only when an invitation is sent, or accepted just now
    const { clinicId, email, roles, updatedAt: sentAt } = invitation;

    let userId: string;
    if ('user' in by) {
      if (by.user.email !== email) throw new MembershipError('wrong-email');
      userId = by.user.id;
    } else {
      // Returns no row when the email is taken, also by a request that is
      // running at the same moment
      const [created] = await tx.user.createManyAndReturn({
        data: [{ email, name: by.newName, isConfirmed: true }],
        skipDuplicates: true,
      });
      if (!created) throw new MembershipError('account-exists');
      userId = created.id;
    }

    const membership = await joinClinic(tx, {
      clinicId,
      userId,
      roles,
      sentAt,
    });
    await tx.activityEvent.create({
      data: {
        clinicId,
        actorId: membership.id,
        action: 'MEMBER_JOINED',
        roles,
      },
    });
    return { userId, membership };
  });
}

import type { Role } from "@prisma/client";
import { basePrisma } from "./client.js";

/**
 * Lookups that run before a clinic is known (sign-in, clinic picker,
 * clinic resolution). They use the plain client on purpose. Keep this file
 * small: every function here bypasses the central filter.
 */

export interface ActiveMembership {
  membershipId: string;
  clinicId: string;
  roles: Role[];
}

/** The user's active membership at one clinic, or null (none, or removed). */
export async function findActiveMembership(
  userId: string,
  clinicId: string,
): Promise<ActiveMembership | null> {
  const m = await basePrisma.membership.findUnique({
    where: { clinicId_userId: { clinicId, userId } },
    select: { id: true, clinicId: true, roles: true, removedAt: true },
  });
  if (!m || m.removedAt) return null;
  return { membershipId: m.id, clinicId: m.clinicId, roles: m.roles };
}

/** All active memberships of a user, for the clinic picker. */
export async function listActiveMemberships(userId: string) {
  return basePrisma.membership.findMany({
    where: { userId, removedAt: null },
    select: { id: true, roles: true, clinic: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
}

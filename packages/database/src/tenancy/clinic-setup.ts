import type { PrismaClient } from '../generated/prisma/client';

/** Another clinic already has this name. */
export class ClinicNameTakenError extends Error {
  constructor(name: string) {
    super(`A clinic called "${name}" already exists`);
    this.name = 'ClinicNameTakenError';
  }
}

/**
 * Creates a clinic and its first admin. An existing account with the admin's
 * email is reused as it is; otherwise one is created. Takes the plain client
 * on purpose: the clinic does not exist yet, so there is no scope to act in.
 * The nested write saves all the rows or none. `adminEmail` must be lowercase.
 */
export async function createClinicWithAdmin(
  prisma: PrismaClient,
  {
    name,
    adminName,
    adminEmail,
  }: { name: string; adminName: string; adminEmail: string },
) {
  // Stops the same clinic being created twice by accident. Only the team
  // creates clinics, so two at the same instant are not a concern.
  const existing = await prisma.clinic.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    select: { name: true },
  });
  if (existing) throw new ClinicNameTakenError(existing.name);

  const { memberships, ...clinic } = await prisma.clinic.create({
    data: {
      name,
      memberships: {
        create: {
          roles: ['ADMIN'],
          user: {
            connectOrCreate: {
              where: { email: adminEmail },
              create: { email: adminEmail, name: adminName },
            },
          },
        },
      },
    },
    select: {
      id: true,
      name: true,
      createdAt: true,
      memberships: {
        select: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  return { clinic, admin: memberships[0]!.user };
}

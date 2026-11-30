import { PrismaClient } from "@prisma/client";

/**
 * The one plain (unfiltered) Prisma client.
 *
 * Do NOT import this outside packages/shared/src/db. Feature code uses the
 * scoped client (`db` from scoped-client.ts). The only other users are the
 * lookups that run before a clinic is known (auth-lookups.ts), the seed
 * script and test helpers.
 */
export const basePrisma = new PrismaClient();

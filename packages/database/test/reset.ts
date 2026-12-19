import { prisma } from '../src/client';
import { seedDemoData, type SeedResult } from '../prisma/seed-data';

/** Empty every table and load the demo data. Test use only. */
export async function resetAndSeed(): Promise<SeedResult> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE entries, care_assignments, memberships, magic_links, sessions, users, clinics CASCADE',
  );
  return seedDemoData(prisma);
}

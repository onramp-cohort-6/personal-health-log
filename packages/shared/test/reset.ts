import { basePrisma } from "../src/db/client.js";
import { seedDemoData, type SeedResult } from "../prisma/seed-data.js";

/** Empty every table and load the demo data. Test use only. */
export async function resetAndSeed(): Promise<SeedResult> {
  await basePrisma.$executeRawUnsafe(
    'TRUNCATE "Entry", "CareAssignment", "Membership", "User", "Clinic" CASCADE',
  );
  return seedDemoData(basePrisma);
}

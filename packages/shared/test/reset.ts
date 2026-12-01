import { basePrisma } from "../src/db/client.js";
import { seedDemoData, type SeedResult } from "../prisma/seed-data.js";

/** Empty every table and load the demo data. Test use only. */
export async function resetAndSeed(): Promise<SeedResult> {
  await basePrisma.$executeRawUnsafe(
    "TRUNCATE entries, care_assignments, memberships, users, clinics CASCADE",
  );
  return seedDemoData(basePrisma);
}

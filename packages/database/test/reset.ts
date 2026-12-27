import { prisma } from '../src/client';
import { seedDemoData, type SeedResult } from '../prisma/seed-data';

/**
 * Empty every table and load the demo data. Test use only. The symptom library
 * stays: it comes from a migration, not from the demo data. TRUNCATE ... CASCADE
 * on clinics would empty it too, so the tables it depends on use DELETE.
 */
export async function resetAndSeed(): Promise<SeedResult> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE entry_symptoms, doses, medications, sleep_records, entries, care_assignments, invitations, activity_events, magic_links, sessions',
  );
  await prisma.$executeRawUnsafe(
    'DELETE FROM symptoms WHERE clinic_id IS NOT NULL',
  );
  for (const table of ['memberships', 'users', 'clinics']) {
    await prisma.$executeRawUnsafe(`DELETE FROM ${table}`);
  }
  return seedDemoData(prisma);
}

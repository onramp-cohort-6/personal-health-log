import type { ScopedClient } from '../database/scoped-db';

/**
 * Locks one version of a medication until the transaction ends. Recording a
 * dose and changing the medication both do this first, so neither decides
 * from something the other is about to change.
 *
 * It writes `updatedAt` back as it was: the scoped client has no raw SQL, and
 * so no SELECT ... FOR UPDATE. False means that the version was changed or
 * deleted after it was read.
 */
export async function lockMedication(
  db: ScopedClient,
  { id, updatedAt }: { id: string; updatedAt: Date },
): Promise<boolean> {
  const locked = await db.medication.updateMany({
    where: { id, updatedAt },
    data: { updatedAt },
  });
  return locked.count === 1;
}

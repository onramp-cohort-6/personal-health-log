import { z } from 'zod';
import { dateSchema } from '../common';

// A patient assigned to the calling doctor in the active clinic
export const patientResponseSchema = z.object({
  /** The patient's membership ID in this clinic, not their user ID */
  id: z.uuid(),
  name: z.string(),
  assignedAt: dateSchema,
  sharesEntries: z.boolean(),
  /** When the newest entry the doctor can see happened; null if none is shared */
  latestSharedEntryAt: dateSchema.nullable(),
});
export type PatientResponse = z.infer<typeof patientResponseSchema>;

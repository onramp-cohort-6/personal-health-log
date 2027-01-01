import { z } from 'zod';
import { dateSchema, localDateSchema, localTimeSchema } from '../common';

/** One version of a medication. Empty `times` means when needed. */
export const medicationResponseSchema = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  name: z.string(),
  dose: z.string().nullable(),
  instructions: z.string().nullable(),
  times: z.array(localTimeSchema),
  reason: z.string().nullable(),
  startedOn: localDateSchema,
  endedOn: localDateSchema.nullable(),
  replacesId: z.uuid().nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export type MedicationResponse = z.infer<typeof medicationResponseSchema>;

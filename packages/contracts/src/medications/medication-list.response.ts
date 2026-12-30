import { z } from 'zod';
import { medicationResponseSchema } from './medication.response';

/** Every medication: the current ones by name, then the last stopped first. */
export const medicationListResponseSchema = z.object({
  medications: z.array(
    z.object({
      /** Newest first. The first one is current, unless it has an end date */
      versions: z.array(medicationResponseSchema).min(1),
      /** False once any version has a recorded dose */
      canDelete: z.boolean(),
    }),
  ),
});
export type MedicationListResponse = z.infer<
  typeof medicationListResponseSchema
>;

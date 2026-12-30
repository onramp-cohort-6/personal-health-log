import { z } from 'zod';
import { dateSchema, localDateSchema, localTimeSchema } from '../common';
import { doseStatusSchema } from './dose-status';

/** One recorded dose. `scheduledTime` is empty for a when-needed dose. */
export const doseResponseSchema = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  medicationId: z.uuid(),
  localDate: localDateSchema,
  scheduledTime: localTimeSchema.nullable(),
  status: doseStatusSchema,
  takenAt: dateSchema.nullable(),
  timeZone: z.string(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export type DoseResponse = z.infer<typeof doseResponseSchema>;

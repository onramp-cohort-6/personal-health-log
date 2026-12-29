import { z } from 'zod';
import { localTimeSchema, timeZoneSchema } from '../common';
import { doseStatusSchema } from './dose-status';

/**
 * Correct a recorded dose. The date and zone stay as saved. A when-needed
 * dose can only change its time.
 */
export const doseUpdateRequestSchema = z.object({
  timeZone: timeZoneSchema,
  status: doseStatusSchema,
  time: localTimeSchema.optional(),
  nextMorning: z.boolean().optional(),
});
export type DoseUpdateRequest = z.infer<typeof doseUpdateRequestSchema>;

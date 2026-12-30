import { z } from 'zod';
import { timeZoneSchema } from '../common';

/** Stopping a medication. The server works out today from the zone. */
export const medicationStopRequestSchema = z.object({
  timeZone: timeZoneSchema,
});
export type MedicationStopRequest = z.infer<typeof medicationStopRequestSchema>;

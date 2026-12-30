import { z } from 'zod';
import { localDateSchema, localTimeSchema, timeZoneSchema } from '../common';
import { doseStatusSchema } from './dose-status';

/**
 * Record one due dose. `time` is required when taken. `nextMorning` puts a
 * time from 04:00 on the morning after the diary day.
 */
export const doseDueRequestSchema = z.object({
  localDate: localDateSchema,
  timeZone: timeZoneSchema,
  scheduledTime: localTimeSchema,
  status: doseStatusSchema,
  time: localTimeSchema.optional(),
  nextMorning: z.boolean().optional(),
});
export type DoseDueRequest = z.infer<typeof doseDueRequestSchema>;

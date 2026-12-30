import { z } from 'zod';
import { localDateSchema, localTimeSchema, timeZoneSchema } from '../common';

/** Record a when-needed dose. It is never skipped. */
export const doseWhenNeededRequestSchema = z.object({
  localDate: localDateSchema,
  timeZone: timeZoneSchema,
  time: localTimeSchema,
  nextMorning: z.boolean().optional(),
});
export type DoseWhenNeededRequest = z.infer<typeof doseWhenNeededRequestSchema>;

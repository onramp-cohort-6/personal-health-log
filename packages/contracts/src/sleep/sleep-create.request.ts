import { z } from 'zod';
import { localDateSchema, localTimeSchema, timeZoneSchema } from '../common';

/** A new sleep period. The date is the calendar day the patient woke up. */
export const sleepCreateRequestSchema = z.object({
  localDate: localDateSchema,
  timeZone: timeZoneSchema,
  bedTime: localTimeSchema,
  wokeTime: localTimeSchema,
});
export type SleepCreateRequest = z.infer<typeof sleepCreateRequestSchema>;

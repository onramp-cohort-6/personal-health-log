import { z } from 'zod';
import { dateSchema, localDateSchema } from '../common';

/** One period of sleep. The length is wokeAt minus bedAt, so it is not stored. */
export const sleepResponseSchema = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  bedAt: dateSchema,
  wokeAt: dateSchema,
  localDate: localDateSchema,
  timeZone: z.string(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export type SleepResponse = z.infer<typeof sleepResponseSchema>;

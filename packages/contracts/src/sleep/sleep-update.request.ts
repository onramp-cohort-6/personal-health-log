import { z } from 'zod';
import { sleepCreateRequestSchema } from './sleep-create.request';

/** The two times again. The wake date and zone cannot change. */
export const sleepUpdateRequestSchema = sleepCreateRequestSchema.omit({
  localDate: true,
  timeZone: true,
});
export type SleepUpdateRequest = z.infer<typeof sleepUpdateRequestSchema>;

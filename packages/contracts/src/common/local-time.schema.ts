import { z } from 'zod';

/** A clock time, as `HH:mm`. */
export const localTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as hours:minutes');
export type LocalTime = z.infer<typeof localTimeSchema>;

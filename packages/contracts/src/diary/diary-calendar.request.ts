import { z } from 'zod';
import { EARLIEST_DATE } from '../common/local-date.schema';

/** The first month the diary accepts. */
export const EARLIEST_MONTH = EARLIEST_DATE.slice(0, 7);

/** A calendar month, as `YYYY-MM`. */
export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Enter a month as year-month')
  .refine((value) => value >= EARLIEST_MONTH, 'Enter a month from 1900 on');
export type Month = z.infer<typeof monthSchema>;

/** The month whose entry counts the calendar asks for. */
export const diaryCalendarRequestSchema = z.object({
  month: monthSchema,
});
export type DiaryCalendarRequest = z.infer<typeof diaryCalendarRequestSchema>;

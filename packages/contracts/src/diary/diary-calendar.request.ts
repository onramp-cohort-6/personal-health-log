import { z } from 'zod';

/** A calendar month, as `YYYY-MM`. */
export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Enter a month as year-month')
  .refine((value) => value >= '1900-01', 'Enter a month from 1900 on');
export type Month = z.infer<typeof monthSchema>;

/** The month whose entry counts the calendar asks for. */
export const diaryCalendarRequestSchema = z.object({
  month: monthSchema,
});
export type DiaryCalendarRequest = z.infer<typeof diaryCalendarRequestSchema>;

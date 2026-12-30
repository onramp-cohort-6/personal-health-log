import { z } from 'zod';
import { localDateSchema } from '../common';
import { monthSchema } from './diary-calendar.request';

const diaryCalendarDaySchema = z.object({
  date: localDateSchema,
  count: z.number().int().positive(),
});

/** Entry counts for one month. Days with none are left out. */
export const diaryCalendarResponseSchema = z.object({
  month: monthSchema,
  days: z.array(diaryCalendarDaySchema),
});
export type DiaryCalendarResponse = z.infer<typeof diaryCalendarResponseSchema>;

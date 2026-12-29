import { z } from 'zod';
import { timeZoneSchema } from '../common';

/** The browser's zone, so the server knows which diary day is today. */
export const diaryDayRequestSchema = z.object({
  timeZone: timeZoneSchema,
});
export type DiaryDayRequest = z.infer<typeof diaryDayRequestSchema>;

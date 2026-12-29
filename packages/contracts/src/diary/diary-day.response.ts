import { z } from 'zod';
import { localDateSchema } from '../common';
import { entryResponseSchema } from '../entries';
import { sleepResponseSchema } from '../sleep';

/** One diary day: entries and sleep. Doses join in a later pull request. */
export const diaryDayResponseSchema = z.object({
  date: localDateSchema,
  entries: z.array(entryResponseSchema),
  sleep: z.array(sleepResponseSchema),
});
export type DiaryDayResponse = z.infer<typeof diaryDayResponseSchema>;

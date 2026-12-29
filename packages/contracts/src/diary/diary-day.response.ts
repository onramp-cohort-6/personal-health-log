import { z } from 'zod';
import { localDateSchema } from '../common';
import { entryResponseSchema } from '../entries';

/** One diary day. Sleep and doses join in later pull requests. */
export const diaryDayResponseSchema = z.object({
  date: localDateSchema,
  entries: z.array(entryResponseSchema),
});
export type DiaryDayResponse = z.infer<typeof diaryDayResponseSchema>;

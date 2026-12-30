import { z } from 'zod';
import { entryResponseSchema } from '../entries';

/** Matching entries, newest first, and the cursor for the next page. */
export const diarySearchResponseSchema = z.object({
  entries: z.array(entryResponseSchema),
  nextCursor: z.uuid().nullable(),
});
export type DiarySearchResponse = z.infer<typeof diarySearchResponseSchema>;

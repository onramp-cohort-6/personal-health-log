import { z } from 'zod';
import { textSchema } from '../common';

/** Words to find, and the page to return. The words go in the body, not the address. */
export const diarySearchRequestSchema = z.object({
  words: textSchema
    .min(1, 'Enter a word to search for')
    .max(200, 'Keep the search to 200 characters or fewer')
    .refine(
      (words) => words.split(/\s+/).length <= 10,
      'Search for at most 10 words',
    ),
  /** `nextCursor` from the previous page */
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiarySearchRequest = z.infer<typeof diarySearchRequestSchema>;

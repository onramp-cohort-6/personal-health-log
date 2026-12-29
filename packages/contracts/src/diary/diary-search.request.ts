import { z } from 'zod';

/** Words to find, and the page to return. The words go in the body, not the address. */
export const diarySearchRequestSchema = z.object({
  words: z.string().trim().min(1, 'Enter a word to search for').max(200),
  /** `nextCursor` from the previous page */
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiarySearchRequest = z.infer<typeof diarySearchRequestSchema>;

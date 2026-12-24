import { z } from 'zod';
import { entryResponseSchema } from './entry.response';

// Response from GET /entries: the calling patient's entries in the active clinic
export const entryListResponseSchema = z.object({
  entries: z.array(entryResponseSchema),
});
export type EntryListResponse = z.infer<typeof entryListResponseSchema>;

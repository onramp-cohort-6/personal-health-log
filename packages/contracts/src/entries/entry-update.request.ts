import { z } from 'zod';
import { entryCreateRequestSchema } from './entry-create.request';

/** The whole entry again. The date and zone cannot change. */
export const entryUpdateRequestSchema = entryCreateRequestSchema.omit({
  localDate: true,
  timeZone: true,
});
export type EntryUpdateRequest = z.infer<typeof entryUpdateRequestSchema>;

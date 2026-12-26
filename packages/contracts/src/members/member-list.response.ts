import { z } from 'zod';
import { memberResponseSchema } from './member.response';

// Response from GET /members: admins first, then doctors, then patients
export const memberListResponseSchema = z.object({
  members: z.array(memberResponseSchema),
  /** All active members of the clinic, not only this page */
  total: z.number().int(),
  /** Pass as `cursor` for the next page; null on the last page */
  nextCursor: z.uuid().nullable(),
});
export type MemberListResponse = z.infer<typeof memberListResponseSchema>;

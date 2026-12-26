import { z } from 'zod';

// Query for GET /members
export const memberListQuerySchema = z.object({
  /** `nextCursor` from the previous page */
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type MemberListQuery = z.infer<typeof memberListQuerySchema>;

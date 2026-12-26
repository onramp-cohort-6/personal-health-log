import { z } from 'zod';
import { roleSchema } from '../clinics';
import { dateSchema } from '../common';

// An active member of the active clinic, as its admins see them
export const memberResponseSchema = z.object({
  /** The membership ID in this clinic, not the user ID */
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  roles: z.array(roleSchema),
  joinedAt: dateSchema,
});
export type MemberResponse = z.infer<typeof memberResponseSchema>;

import { z } from 'zod';
import { roleSchema } from './role.schema';

// One of the signed-in user's active clinic memberships
export const membershipResponseSchema = z.object({
  id: z.uuid(),
  roles: z.array(roleSchema),
  clinic: z.object({
    id: z.uuid(),
    name: z.string(),
  }),
});
export type MembershipResponse = z.infer<typeof membershipResponseSchema>;

import { z } from 'zod';
import { membershipResponseSchema } from './membership.response';

// Response from GET /clinics: the clinics the user can act in, for the clinic picker
export const membershipListResponseSchema = z.object({
  memberships: z.array(membershipResponseSchema),
});
export type MembershipListResponse = z.infer<
  typeof membershipListResponseSchema
>;

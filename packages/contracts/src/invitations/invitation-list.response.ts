import { z } from 'zod';
import { invitationResponseSchema } from './invitation.response';

// Response from GET /invitations: those not accepted yet, newest first. Not
// paged, because a clinic can have at most 100 of them.
export const invitationListResponseSchema = z.object({
  invitations: z.array(invitationResponseSchema),
});
export type InvitationListResponse = z.infer<
  typeof invitationListResponseSchema
>;

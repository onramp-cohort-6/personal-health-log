import { z } from 'zod';
import { nameSchema } from '../common';
import { invitationTokenSchema } from '../invitations';

// Request for POST /auth/register/invitation. The email comes from the
// invitation, so nobody can pick another one.
export const invitationRegisterRequestSchema = z.object({
  token: invitationTokenSchema,
  name: nameSchema,
});
export type InvitationRegisterRequest = z.infer<
  typeof invitationRegisterRequestSchema
>;

import { z } from 'zod';

// The secret in an invitation link: 32 random bytes as hex
export const invitationTokenSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, 'Invalid invitation link');

// Request for POST /invitations/preview and POST /invitations/accept
export const invitationTokenRequestSchema = z.object({
  token: invitationTokenSchema,
});
export type InvitationTokenRequest = z.infer<
  typeof invitationTokenRequestSchema
>;

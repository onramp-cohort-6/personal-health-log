import { z } from 'zod';
import { invitationTokenSchema } from '../invitations';

// Request for POST /auth/magic-link
export const magicLinkRequestSchema = z.object({
  // Normalize before validating so surrounding whitespace is not an error
  email: z.string().trim().toLowerCase().pipe(z.email()),
  // Signing in to accept an invitation: the emailed link leads back to it.
  // Only a token fits here, never an address, so it cannot redirect elsewhere.
  invitationToken: invitationTokenSchema.optional(),
});
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;

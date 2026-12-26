import { z } from 'zod';
import { roleSchema } from '../clinics';
import { dateSchema } from '../common';

// An invitation as the clinic's admins see it. Never includes the token.
export const invitationResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  roles: z.array(roleSchema),
  /** The name of the admin who sent it last, and when */
  invitedBy: z.string(),
  sentAt: dateSchema,
  expiresAt: dateSchema,
  /** The link no longer works; sending it again makes a new one */
  expired: z.boolean(),
});
export type InvitationResponse = z.infer<typeof invitationResponseSchema>;

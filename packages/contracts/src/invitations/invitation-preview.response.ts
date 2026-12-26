import { z } from 'zod';
import { roleSchema } from '../clinics';

// Response from POST /invitations/preview, for whoever holds the link
export const invitationPreviewResponseSchema = z.object({
  clinicName: z.string(),
  email: z.email(),
  roles: z.array(roleSchema),
  /** Whether that email must sign in, or may create an account */
  hasAccount: z.boolean(),
});
export type InvitationPreviewResponse = z.infer<
  typeof invitationPreviewResponseSchema
>;

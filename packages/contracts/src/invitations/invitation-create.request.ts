import { z } from 'zod';
import { roleSetSchema } from '../clinics';
import { emailSchema } from '../common';

// Request for POST /invitations
export const invitationCreateRequestSchema = z.object({
  email: emailSchema,
  roles: roleSetSchema,
});
export type InvitationCreateRequest = z.infer<
  typeof invitationCreateRequestSchema
>;

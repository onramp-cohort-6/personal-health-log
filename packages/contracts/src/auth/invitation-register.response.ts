import { z } from 'zod';
import { membershipResponseSchema } from '../clinics';
import { userResponseSchema } from '../users';

// Response from POST /auth/register/invitation, which also signs the person in
export const invitationRegisterResponseSchema = z.object({
  user: userResponseSchema,
  membership: membershipResponseSchema,
});
export type InvitationRegisterResponse = z.infer<
  typeof invitationRegisterResponseSchema
>;

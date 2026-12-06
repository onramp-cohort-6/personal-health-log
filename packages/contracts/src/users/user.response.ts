import { z } from 'zod';

// Response from /auth/me. Roles are per clinic: see clinics/membership.response.ts
export const userResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  isConfirmed: z.boolean(),
});
export type UserResponse = z.infer<typeof userResponseSchema>;

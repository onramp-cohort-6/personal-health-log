import { z } from 'zod';

// Request for POST /auth/magic-link/verify
export const magicLinkVerifyRequestSchema = z.object({
  // 32 random bytes as hex, as AuthService creates them
  token: z.string().regex(/^[0-9a-f]{64}$/, 'Invalid sign-in link'),
});
export type MagicLinkVerifyRequest = z.infer<
  typeof magicLinkVerifyRequestSchema
>;

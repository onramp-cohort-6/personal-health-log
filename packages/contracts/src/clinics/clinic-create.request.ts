import { z } from 'zod';
import { emailSchema, nameSchema } from '../common';

// A new clinic and its first admin
export const clinicCreateRequestSchema = z.object({
  name: nameSchema,
  adminName: nameSchema,
  adminEmail: emailSchema,
});
export type ClinicCreateRequest = z.infer<typeof clinicCreateRequestSchema>;

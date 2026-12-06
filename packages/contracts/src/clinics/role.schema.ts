import { z } from 'zod';

// A member's role at one clinic. A membership can hold several (DOCTOR + ADMIN)
export const roleSchema = z.enum(['PATIENT', 'DOCTOR', 'ADMIN']);
export type Role = z.infer<typeof roleSchema>;

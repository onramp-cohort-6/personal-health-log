import { z } from 'zod';

export const doseStatusSchema = z.enum(['TAKEN', 'SKIPPED']);
export type DoseStatus = z.infer<typeof doseStatusSchema>;

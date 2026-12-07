import { z } from 'zod';
import { patientResponseSchema } from './patient.response';

// Response from GET /patients: the calling doctor's patients in the active clinic
export const patientListResponseSchema = z.object({
  patients: z.array(patientResponseSchema),
});
export type PatientListResponse = z.infer<typeof patientListResponseSchema>;

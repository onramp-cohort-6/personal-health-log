import { z } from 'zod';
import { symptomResponseSchema } from './symptom.response';

export const symptomListResponseSchema = z.object({
  symptoms: z.array(symptomResponseSchema),
});
export type SymptomListResponse = z.infer<typeof symptomListResponseSchema>;

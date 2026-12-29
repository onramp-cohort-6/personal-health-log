import { z } from 'zod';

export const symptomResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  library: z.boolean(),
});
export type SymptomResponse = z.infer<typeof symptomResponseSchema>;

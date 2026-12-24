import { z } from 'zod';
import { dateSchema } from '../common';

// One diary entry
export const entryResponseSchema = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  occurredAt: dateSchema,
  note: z.string().nullable(), // empty when only a mood or symptoms were logged
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export type EntryResponse = z.infer<typeof entryResponseSchema>;

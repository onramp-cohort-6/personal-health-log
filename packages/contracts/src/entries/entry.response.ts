import { z } from 'zod';
import { dateSchema, localDateSchema } from '../common';
import { moodSchema } from './mood.schema';

export const entrySymptomResponseSchema = z.object({
  symptomId: z.uuid(),
  name: z.string(),
  severity: z.number().int().min(1).max(5),
});
export type EntrySymptomResponse = z.infer<typeof entrySymptomResponseSchema>;

// One diary entry
export const entryResponseSchema = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  occurredAt: dateSchema,
  localDate: localDateSchema,
  timeZone: z.string(),
  mood: moodSchema.nullable(),
  note: z.string().nullable(), // empty when only a mood or symptoms were logged
  symptoms: z.array(entrySymptomResponseSchema),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export type EntryResponse = z.infer<typeof entryResponseSchema>;

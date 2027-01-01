import { z } from 'zod';
import {
  localDateSchema,
  localTimeSchema,
  textSchema,
  timeZoneSchema,
} from '../common';
import { moodSchema } from './mood.schema';

const severitySchema = z
  .number()
  .int()
  .min(1, 'Choose a severity from 1 to 5')
  .max(5, 'Choose a severity from 1 to 5');

/** Two spaces in a row become one, so that they do not make a second symptom */
const symptomNameSchema = textSchema
  .overwrite((name) => name.replace(/\s+/g, ' '))
  .min(1, 'Enter a symptom name')
  .max(40, 'Keep the symptom to 40 characters or fewer');

/** A chip (`symptomId`) or a name the patient typed. */
export const entrySymptomRequestSchema = z.union([
  z.object({ symptomId: z.uuid(), severity: severitySchema }),
  z.object({ name: symptomNameSchema, severity: severitySchema }),
]);
export type EntrySymptomRequest = z.infer<typeof entrySymptomRequestSchema>;

const entryFields = {
  time: localTimeSchema,
  mood: moodSchema.nullable().optional(),
  note: textSchema
    .max(1000, 'Keep the note to 1000 characters or fewer')
    .nullable()
    .optional(),
  symptoms: z
    .array(entrySymptomRequestSchema)
    .max(20, 'Add at most 20 symptoms')
    .default([]),
};

/** A new entry. The date is the diary day on screen. */
export const entryCreateRequestSchema = z.object({
  localDate: localDateSchema,
  timeZone: timeZoneSchema,
  ...entryFields,
});
export type EntryCreateRequest = z.infer<typeof entryCreateRequestSchema>;

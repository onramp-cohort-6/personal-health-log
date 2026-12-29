import { z } from 'zod';
import { localDateSchema, localTimeSchema, timeZoneSchema } from '../common';

const medicationNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a medication name')
  .max(60, 'Keep the name to 60 characters or fewer');

const medicationDoseSchema = z
  .string()
  .trim()
  .max(40, 'Keep the dose to 40 characters or fewer')
  .nullable()
  .optional();

const medicationReasonSchema = z
  .string()
  .trim()
  .max(80, 'Keep the reason to 80 characters or fewer')
  .nullable()
  .optional();

/** Fields the patient writes for a medication. Empty times means when needed. */
export const medicationFields = {
  name: medicationNameSchema,
  dose: medicationDoseSchema,
  times: z.array(localTimeSchema),
  reason: medicationReasonSchema,
};

/** A new medication. The date is the diary day on screen. */
export const medicationCreateRequestSchema = z.object({
  localDate: localDateSchema,
  timeZone: timeZoneSchema,
  ...medicationFields,
});
export type MedicationCreateRequest = z.infer<
  typeof medicationCreateRequestSchema
>;

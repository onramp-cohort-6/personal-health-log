import { z } from 'zod';
import {
  localDateSchema,
  localTimeSchema,
  textSchema,
  timeZoneSchema,
} from '../common';

const medicationNameSchema = textSchema
  .min(1, 'Enter a medication name')
  .max(60, 'Keep the name to 60 characters or fewer');

const medicationDoseSchema = textSchema
  .max(40, 'Keep the dose to 40 characters or fewer')
  .nullable()
  .optional();

const medicationInstructionsSchema = textSchema
  .max(200, 'Keep the instructions to 200 characters or fewer')
  .nullable()
  .optional();

const medicationReasonSchema = textSchema
  .max(80, 'Keep the reason to 80 characters or fewer')
  .nullable()
  .optional();

/** Fields the patient writes for a medication. Empty times means when needed. */
export const medicationFields = {
  name: medicationNameSchema,
  dose: medicationDoseSchema,
  instructions: medicationInstructionsSchema,
  times: z.array(localTimeSchema).max(12, 'Add at most 12 times'),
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

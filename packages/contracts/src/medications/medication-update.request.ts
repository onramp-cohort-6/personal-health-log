import { z } from 'zod';
import { timeZoneSchema } from '../common';
import { medicationFields } from './medication-create.request';

/**
 * A complete replacement of the current version. `updatedAt` is the value
 * the page loaded, so an out-of-date edit is refused.
 */
export const medicationUpdateRequestSchema = z.object({
  timeZone: timeZoneSchema,
  updatedAt: z.iso.datetime(),
  ...medicationFields,
});
export type MedicationUpdateRequest = z.infer<
  typeof medicationUpdateRequestSchema
>;

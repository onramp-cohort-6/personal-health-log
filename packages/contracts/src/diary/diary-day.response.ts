import { z } from 'zod';
import { dateSchema, localDateSchema, localTimeSchema } from '../common';
import { doseStatusSchema } from '../doses/dose-status';
import { entryResponseSchema } from '../entries';
import { sleepResponseSchema } from '../sleep';

const doseRecordSchema = z.object({
  id: z.uuid(),
  status: doseStatusSchema,
  takenAt: dateSchema.nullable(),
  timeZone: z.string(),
});

const replacedBySchema = z
  .object({
    dose: z.string().nullable(),
    times: z.array(localTimeSchema),
  })
  .nullable();

const currentMedicationSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    dose: z.string().nullable(),
    instructions: z.string().nullable(),
    times: z.array(localTimeSchema),
    reason: z.string().nullable(),
    startedOn: localDateSchema,
    replacesId: z.uuid().nullable(),
    updatedAt: dateSchema,
  })
  .nullable();

const dueDoseSchema = z.object({
  medicationId: z.uuid(),
  name: z.string(),
  dose: z.string().nullable(),
  instructions: z.string().nullable(),
  reason: z.string().nullable(),
  scheduledTime: localTimeSchema,
  record: doseRecordSchema.nullable(),
  replacedBy: replacedBySchema,
  current: currentMedicationSchema,
  canDelete: z.boolean(),
});

const whenNeededDoseSchema = z.object({
  medicationId: z.uuid(),
  name: z.string(),
  dose: z.string().nullable(),
  instructions: z.string().nullable(),
  reason: z.string().nullable(),
  canRecord: z.boolean(),
  records: z.array(
    z.object({
      id: z.uuid(),
      takenAt: dateSchema,
      timeZone: z.string(),
    }),
  ),
  replacedBy: replacedBySchema,
  current: currentMedicationSchema,
  canDelete: z.boolean(),
});

export type DueDose = z.infer<typeof dueDoseSchema>;
export type WhenNeededDose = z.infer<typeof whenNeededDoseSchema>;

/** One diary day: entries, sleep, due doses and when-needed doses. */
export const diaryDayResponseSchema = z.object({
  date: localDateSchema,
  entries: z.array(entryResponseSchema),
  sleep: z.array(sleepResponseSchema),
  due: z.array(dueDoseSchema),
  whenNeeded: z.array(whenNeededDoseSchema),
});
export type DiaryDayResponse = z.infer<typeof diaryDayResponseSchema>;

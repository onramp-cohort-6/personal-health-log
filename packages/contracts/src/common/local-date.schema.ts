import { z } from 'zod';

const isRealDay = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
};

/** The first day the diary accepts. */
export const EARLIEST_DATE = '1900-01-01';

/** A calendar day, as `YYYY-MM-DD`. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date as year-month-day')
  .refine(isRealDay, 'Enter a real date')
  .refine((value) => value >= EARLIEST_DATE, 'Enter a date from 1900 on');
export type LocalDate = z.infer<typeof localDateSchema>;

import { z } from 'zod';

const isTimeZone = (zone: string) => {
  try {
    Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

/** An IANA time zone, such as `Asia/Beirut`. */
export const timeZoneSchema = z
  .string()
  .refine(isTimeZone, 'Enter a valid time zone');
export type TimeZone = z.infer<typeof timeZoneSchema>;

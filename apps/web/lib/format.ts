import type { DateField } from '@repo/contracts';

const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

/** A date as "3 Sep" */
export function formatDayMonth(date: DateField): string {
  return dayMonth.format(new Date(date));
}

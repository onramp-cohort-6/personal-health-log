import { Temporal } from 'temporal-polyfill';

/** A diary day starts at 4 am, not at midnight. */
export const DIARY_DAY_START = '04:00';

/** Device clocks may be a minute or two ahead, so a near-future time is allowed. */
export const FUTURE_ALLOWANCE_MS = 2 * 60 * 1000;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

export interface LocalParts {
  date: string;
  time: string;
}

function parseDate(date: string): Temporal.PlainDate {
  if (!DATE.test(date)) throw new Error(`Invalid date: ${date}`);
  return Temporal.PlainDate.from(date);
}

function parseTime(time: string): { hour: number; minute: number } {
  if (!TIME.test(time)) throw new Error(`Invalid time: ${time}`);
  const hour = Number(time.slice(0, 2));
  const minute = Number(time.slice(3, 5));
  if (hour > 23 || minute > 59) throw new Error(`Invalid time: ${time}`);
  return { hour, minute };
}

/**
 * A local date and time in a zone, as an exact moment.
 * A skipped clock time moves forward. A repeated clock time takes the first.
 */
function zonedDateTime(
  date: string,
  time: string,
  timeZone: string,
): Temporal.ZonedDateTime {
  const plainDate = parseDate(date);
  const { hour, minute } = parseTime(time);
  return Temporal.ZonedDateTime.from(
    {
      timeZone,
      year: plainDate.year,
      month: plainDate.month,
      day: plainDate.day,
      hour,
      minute,
    },
    { disambiguation: 'compatible' },
  );
}

/** Local calendar date, time and zone to a moment. */
export function momentFromLocal(
  date: string,
  time: string,
  timeZone: string,
): Date {
  return new Date(zonedDateTime(date, time, timeZone).epochMilliseconds);
}

/** A moment, as the local calendar date and time in a zone. */
export function localFromMoment(moment: Date, timeZone: string): LocalParts {
  const zoned = Temporal.Instant.fromEpochMilliseconds(
    moment.getTime(),
  ).toZonedDateTimeISO(timeZone);
  return {
    date: zoned.toPlainDate().toString(),
    time: `${String(zoned.hour).padStart(2, '0')}:${String(zoned.minute).padStart(2, '0')}`,
  };
}

export function nextDay(date: string): string {
  return parseDate(date).add({ days: 1 }).toString();
}

export function previousDay(date: string): string {
  return parseDate(date).subtract({ days: 1 }).toString();
}

/**
 * The calendar date of a clock time on a diary day.
 * A time before 04:00 is the night after that day.
 */
export function calendarDateOf(diaryDay: string, time: string): string {
  parseDate(diaryDay);
  parseTime(time);
  return time < DIARY_DAY_START ? nextDay(diaryDay) : diaryDay;
}

/**
 * A diary day, a clock time and a zone, as an exact moment.
 * 00:20 on Sunday's diary day is Monday 00:20.
 */
export function momentFromDiaryTime(
  diaryDay: string,
  time: string,
  timeZone: string,
): Date {
  return momentFromLocal(calendarDateOf(diaryDay, time), time, timeZone);
}

/** The diary day a moment belongs to in a zone. */
export function diaryDayOf(moment: Date, timeZone: string): string {
  const { date, time } = localFromMoment(moment, timeZone);
  return time < DIARY_DAY_START ? previousDay(date) : date;
}

/** Today's diary day in a zone. */
export function diaryToday(timeZone: string, now: Date = new Date()): string {
  return diaryDayOf(now, timeZone);
}

/** True when the moment is more than two minutes after now. */
export function isInTheFuture(moment: Date, now: Date = new Date()): boolean {
  return moment.getTime() - now.getTime() > FUTURE_ALLOWANCE_MS;
}

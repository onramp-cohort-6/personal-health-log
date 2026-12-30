import { localFromMoment, momentFromLocal, previousDay } from './local-time';

const MAX_MINUTES = 24 * 60;

export interface SleepPeriod {
  bedAt: Date;
  wokeAt: Date;
  bedDate: string;
  wokeDate: string;
  bedTime: string;
  wokeTime: string;
  minutes: number;
}

export type SleepPeriodResult =
  { ok: true; period: SleepPeriod } | { ok: false; message: string };

const SAME_TIME = 'Fell asleep and woke up cannot be the same time.';
const TOO_LONG = 'Sleep cannot last more than 24 hours.';
const ENDS_FIRST = 'Woke up must be after falling asleep.';

function skippedMessage(time: string): string {
  return `${time} did not exist that night.`;
}

/** True when that local time was skipped by a clock change. */
function wasSkipped(date: string, time: string, timeZone: string): boolean {
  const parts = localFromMoment(
    momentFromLocal(date, time, timeZone),
    timeZone,
  );
  return parts.date !== date || parts.time !== time;
}

/**
 * Two clock times and the wake date, as a sleep period.
 * Sleep ignores the 4 am rule: waking at 03:00 belongs to that calendar date.
 * If falling asleep is later than waking, the patient went to bed the evening before.
 * The order is checked after converting, because a skipped time moves forward.
 */
export function sleepPeriod(
  wakeDate: string,
  bedTime: string,
  wokeTime: string,
  timeZone: string,
): SleepPeriodResult {
  if (bedTime === wokeTime) return { ok: false, message: SAME_TIME };

  const wokeDate = wakeDate;
  const bedDate = bedTime > wokeTime ? previousDay(wakeDate) : wakeDate;

  if (wasSkipped(bedDate, bedTime, timeZone)) {
    return { ok: false, message: skippedMessage(bedTime) };
  }
  if (wasSkipped(wokeDate, wokeTime, timeZone)) {
    return { ok: false, message: skippedMessage(wokeTime) };
  }

  const bedAt = momentFromLocal(bedDate, bedTime, timeZone);
  const wokeAt = momentFromLocal(wokeDate, wokeTime, timeZone);
  if (wokeAt.getTime() <= bedAt.getTime()) {
    return { ok: false, message: ENDS_FIRST };
  }

  const minutes = Math.round((wokeAt.getTime() - bedAt.getTime()) / 60_000);
  if (minutes > MAX_MINUTES) return { ok: false, message: TOO_LONG };

  return {
    ok: true,
    period: {
      bedAt,
      wokeAt,
      bedDate,
      wokeDate,
      bedTime,
      wokeTime,
      minutes,
    },
  };
}

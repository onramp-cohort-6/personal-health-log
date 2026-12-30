import {
  DIARY_DAY_START,
  calendarDateOf,
  momentFromDiaryTime,
  momentFromLocal,
  nextDay,
} from './local-time';

const DAY_MINUTES = 24 * 60;
const START_MINUTES = 4 * 60;
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

export type RecordedDose = {
  scheduledTime: string;
  status: 'TAKEN' | 'SKIPPED';
};

/** Minutes from the 4 am start of the diary day. 00:30 comes after 23:00. */
export function diaryMinutes(time: string): number {
  const minutes = clockMinutes(time);
  return minutes >= START_MINUTES
    ? minutes - START_MINUTES
    : minutes + (DAY_MINUTES - START_MINUTES);
}

/** Distance between two scheduled times, in diary-day order. */
export function timeDistance(a: string, b: string): number {
  return Math.abs(diaryMinutes(a) - diaryMinutes(b));
}

/**
 * The nearest time in `times`. A tie goes to the earlier time of the diary day.
 */
export function nearestTime(from: string, times: string[]): string | null {
  if (times.length === 0) return null;
  let best = times[0]!;
  let bestDistance = timeDistance(from, best);
  for (const time of times.slice(1)) {
    const distance = timeDistance(from, time);
    if (
      distance < bestDistance ||
      (distance === bestDistance && diaryMinutes(time) < diaryMinutes(best))
    ) {
      best = time;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * New times that are still due after a schedule change.
 * Several recorded doses can cover the same new time. A skipped dose covers
 * a new time only when that time is unchanged. A taken dose does not cover a
 * new time when an old time that was not taken is nearer to it.
 */
export function dueTimesAfterChange(
  oldTimes: string[],
  newTimes: string[],
  recorded: RecordedDose[],
): string[] {
  if (newTimes.length === 0) return [];
  if (sameTimes(oldTimes, newTimes)) {
    const takenOrSkipped = new Set(recorded.map((row) => row.scheduledTime));
    return newTimes.filter((time) => !takenOrSkipped.has(time));
  }

  const recordedTimes = new Set(recorded.map((row) => row.scheduledTime));
  const unrecordedOld = oldTimes.filter((time) => !recordedTimes.has(time));
  const covered = new Set<string>();

  for (const row of recorded) {
    if (row.status === 'SKIPPED') {
      if (newTimes.includes(row.scheduledTime)) covered.add(row.scheduledTime);
      continue;
    }
    const target = nearestTime(row.scheduledTime, newTimes);
    if (!target) continue;
    const takenDistance = timeDistance(row.scheduledTime, target);
    const blocked = unrecordedOld.some(
      (time) => timeDistance(time, target) < takenDistance,
    );
    if (!blocked) covered.add(target);
  }

  return newTimes.filter((time) => !covered.has(time));
}

/**
 * The moment a dose was taken. `nextMorning` puts a time from 04:00 on the
 * morning after the diary day: Sunday's 20:00 dose, taken Monday at 08:30.
 */
export function momentFromDoseTime(
  diaryDay: string,
  time: string,
  timeZone: string,
  nextMorning = false,
): Date {
  if (nextMorning && time >= DIARY_DAY_START) {
    return momentFromLocal(nextDay(diaryDay), time, timeZone);
  }
  return momentFromDiaryTime(diaryDay, time, timeZone);
}

/** True when `takenAt` is more than 4 hours before the scheduled time. */
export function isMoreThanFourHoursEarly(
  diaryDay: string,
  scheduledTime: string,
  takenAt: Date,
  timeZone: string,
): boolean {
  const due = momentFromDiaryTime(diaryDay, scheduledTime, timeZone).getTime();
  return due - takenAt.getTime() > FOUR_HOURS_MS;
}

/** The calendar date of a dose time, including the morning after. */
export function calendarDateOfDose(
  diaryDay: string,
  time: string,
  nextMorning = false,
): string {
  if (nextMorning && time >= DIARY_DAY_START) return nextDay(diaryDay);
  return calendarDateOf(diaryDay, time);
}

function clockMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

function sameTimes(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((time, i) => time === right[i]);
}

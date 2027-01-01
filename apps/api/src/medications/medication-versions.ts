import { previousDay } from '@repo/time';

export const NOT_CURRENT = 'This medication has changed. Reload the page.';

export type ChangeDecision =
  | { kind: 'correct' }
  | { kind: 'in-place' }
  | { kind: 'reopen' }
  | { kind: 'clean'; oldEndsOn: string; newStartsOn: string }
  | { kind: 'crossover'; newStartsOn: string }
  | { kind: 'refuse'; message: string };

export type StopDecision =
  | { kind: 'delete' }
  | { kind: 'end'; endedOn: string }
  | { kind: 'refuse'; message: string };

/** Later of two diary days, as `YYYY-MM-DD`. */
export function laterDay(a: string, b: string): string {
  return a >= b ? a : b;
}

/**
 * The day a change or a stop takes effect: today, or the start date or last
 * recorded dose if that is later.
 */
export function effectDay(
  today: string,
  startedOn: string,
  lastDoseOn: string | null,
): string {
  let day = laterDay(today, startedOn);
  if (lastDoseOn) day = laterDay(day, lastDoseOn);
  return day;
}

/** True when the dose and times are the same. Time order does not matter. */
export function sameSchedule(
  dose: string | null,
  times: string[],
  nextDose: string | null,
  nextTimes: string[],
): boolean {
  if ((dose ?? null) !== (nextDose ?? null)) return false;
  const a = [...times].sort();
  const b = [...nextTimes].sort();
  return a.length === b.length && a.every((time, i) => time === b[i]);
}

export function hasDuplicateTimes(times: string[]): boolean {
  return new Set(times).size !== times.length;
}

/**
 * What a change does to the current version.
 * Name, instructions and reason can change without starting a new version.
 * Undoing a change that was never used reopens the version before it.
 */
export function decideChange(input: {
  current: boolean;
  today: string;
  startedOn: string;
  lastDoseOn: string | null;
  doseOnEffectDay: boolean;
  /** The version this one took over from */
  previous: { dose: string | null; times: string[] } | null;
  dose: string | null;
  times: string[];
  nextDose: string | null;
  nextTimes: string[];
}): ChangeDecision {
  if (!input.current) return { kind: 'refuse', message: NOT_CURRENT };
  if (sameSchedule(input.dose, input.times, input.nextDose, input.nextTimes)) {
    return { kind: 'correct' };
  }

  const day = effectDay(input.today, input.startedOn, input.lastDoseOn);
  if (input.doseOnEffectDay) {
    return { kind: 'crossover', newStartsOn: day };
  }
  if (input.startedOn === day) {
    const { previous, nextDose, nextTimes } = input;
    const undone =
      previous !== null &&
      sameSchedule(previous.dose, previous.times, nextDose, nextTimes);
    return { kind: undone ? 'reopen' : 'in-place' };
  }
  return {
    kind: 'clean',
    oldEndsOn: previousDay(day),
    newStartsOn: day,
  };
}

/**
 * What a stop does. A version that started on the effect day and has no
 * recorded dose is deleted, because it cannot end before it starts as unused.
 */
export function decideStop(input: {
  current: boolean;
  today: string;
  startedOn: string;
  lastDoseOn: string | null;
  versionHasDose: boolean;
}): StopDecision {
  if (!input.current) return { kind: 'refuse', message: NOT_CURRENT };
  const day = effectDay(input.today, input.startedOn, input.lastDoseOn);
  if (input.startedOn === day && !input.versionHasDose) {
    return { kind: 'delete' };
  }
  return { kind: 'end', endedOn: day };
}

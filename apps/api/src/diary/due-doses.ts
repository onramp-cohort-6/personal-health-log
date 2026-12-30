import type { DueDose, WhenNeededDose } from '@repo/contracts';
import {
  diaryDayOf,
  diaryMinutes,
  dueTimesAfterChange,
  momentFromDiaryTime,
} from '@repo/time';
import { dayFromDate } from '../common';

export type MedicationDayRow = {
  id: string;
  name: string;
  dose: string | null;
  times: string[];
  reason: string | null;
  startedOn: Date;
  endedOn: Date | null;
  replacesId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DoseDayRow = {
  id: string;
  medicationId: string;
  localDate: Date;
  scheduledTime: string | null;
  status: 'TAKEN' | 'SKIPPED';
  takenAt: Date | null;
  timeZone: string;
};

export function dosesForDay(input: {
  date: string;
  today: string;
  timeZone: string;
  medications: MedicationDayRow[];
  doses: DoseDayRow[];
  dosesOnAnyDay: Set<string>;
}): { due: DueDose[]; whenNeeded: WhenNeededDose[] } {
  const chains = chainsOf(input.medications);
  const due: DueDose[] = [];
  const whenNeeded: WhenNeededDose[] = [];

  for (const chain of chains) {
    const applying = chain.filter((row) => appliesOn(row, input.date));
    if (applying.length === 0) continue;
    const last = applying[applying.length - 1]!;
    const current = currentOf(chain);
    const canDelete = chain.every((row) => !input.dosesOnAnyDay.has(row.id));
    const dayDoses = input.doses.filter(
      (dose) =>
        dayFromDate(dose.localDate) === input.date &&
        applying.some((row) => row.id === dose.medicationId),
    );
    const shared = { replacedBy: null, current, canDelete };

    if (last.times.length === 0) {
      for (const version of applying) {
        if (version.times.length > 0) {
          due.push(
            ...recordedDueRows(version, dayDoses, last, current, canDelete),
          );
          continue;
        }
        // Changed that day: a dose already taken stays on the page
        const records = neededRecords(version, dayDoses);
        if (version.id === last.id || records.length === 0) continue;
        whenNeeded.push({
          medicationId: version.id,
          name: version.name,
          dose: version.dose,
          reason: version.reason,
          canRecord: false,
          records,
          replacedBy: replacedByOf(version, last),
          current,
          canDelete,
        });
      }
      whenNeeded.push({
        medicationId: last.id,
        name: last.name,
        dose: last.dose,
        reason: last.reason,
        canRecord: last.endedOn === null,
        records: neededRecords(last, dayDoses),
        ...shared,
        replacedBy: null,
      });
      continue;
    }

    const earlier = applying.filter((row) => row.id !== last.id);
    const fromWhenNeeded = earlier.some((row) => row.times.length === 0);
    const oldTimes = fromWhenNeeded
      ? []
      : earlier.length
        ? uniqueTimes(earlier.flatMap((row) => row.times))
        : last.times;
    const earlierRecorded = dayDoses
      .filter((dose) => dose.scheduledTime && dose.medicationId !== last.id)
      .map((dose) => ({
        scheduledTime: dose.scheduledTime!,
        status: dose.status,
      }));
    const lastRecorded = new Set(
      dayDoses
        .filter((dose) => dose.medicationId === last.id && dose.scheduledTime)
        .map((dose) => dose.scheduledTime!),
    );
    const stillDue = dueTimesAfterChange(
      oldTimes,
      last.times,
      earlier.length
        ? earlierRecorded
        : dayDoses
            .filter((dose) => dose.scheduledTime)
            .map((dose) => ({
              scheduledTime: dose.scheduledTime!,
              status: dose.status,
            })),
    ).filter((time) => !lastRecorded.has(time));
    const stopToday =
      last.endedOn !== null &&
      dayFromDate(last.endedOn) === input.date &&
      input.date === input.today;

    for (const version of applying) {
      due.push(...recordedDueRows(version, dayDoses, last, current, canDelete));
    }

    if (!stopToday) {
      for (const time of stillDue) {
        if (ignoredFirstDay(last, input.date, time, input.timeZone, dayDoses)) {
          continue;
        }
        due.push({
          medicationId: last.id,
          name: last.name,
          dose: last.dose,
          reason: last.reason,
          scheduledTime: time,
          record: null,
          replacedBy: null,
          current,
          canDelete,
        });
      }
    }

    for (const version of applying) {
      if (version.times.length === 0) {
        whenNeeded.push({
          medicationId: version.id,
          name: version.name,
          dose: version.dose,
          reason: version.reason,
          canRecord: false,
          records: neededRecords(version, dayDoses),
          replacedBy: replacedByOf(version, last),
          current,
          canDelete,
        });
      }
    }
  }

  due.sort(byDue);
  whenNeeded.sort((a, b) => a.name.localeCompare(b.name));
  return { due, whenNeeded };
}

export function offersDue(
  list: DueDose[],
  medicationId: string,
  scheduledTime: string,
): boolean {
  return list.some(
    (row) =>
      row.medicationId === medicationId &&
      row.scheduledTime === scheduledTime &&
      row.record === null,
  );
}

export function offersWhenNeeded(
  list: WhenNeededDose[],
  medicationId: string,
): boolean {
  return list.some((row) => row.medicationId === medicationId && row.canRecord);
}

function neededRecords(
  version: MedicationDayRow,
  dayDoses: DoseDayRow[],
): WhenNeededDose['records'] {
  return dayDoses
    .filter(
      (dose) => dose.medicationId === version.id && dose.scheduledTime === null,
    )
    .map((dose) => ({
      id: dose.id,
      takenAt: dose.takenAt!,
      timeZone: dose.timeZone,
    }));
}

function recordedDueRows(
  version: MedicationDayRow,
  dayDoses: DoseDayRow[],
  last: MedicationDayRow,
  current: DueDose['current'],
  canDelete: boolean,
): DueDose[] {
  return dayDoses
    .filter(
      (dose) => dose.medicationId === version.id && dose.scheduledTime !== null,
    )
    .map((dose) => ({
      medicationId: version.id,
      name: version.name,
      dose: version.dose,
      reason: version.reason,
      scheduledTime: dose.scheduledTime!,
      record: {
        id: dose.id,
        status: dose.status,
        takenAt: dose.takenAt,
        timeZone: dose.timeZone,
      },
      replacedBy: replacedByOf(version, last),
      current,
      canDelete,
    }));
}

function replacedByOf(
  version: MedicationDayRow,
  last: MedicationDayRow,
): DueDose['replacedBy'] {
  if (version.id === last.id) return null;
  const losesDose = version.dose !== last.dose;
  const losesTime = version.times.some((time) => !last.times.includes(time));
  if (!losesDose && !losesTime) return null;
  return { dose: last.dose, times: last.times };
}

function currentOf(chain: MedicationDayRow[]): DueDose['current'] {
  const last = chain[chain.length - 1]!;
  if (last.endedOn !== null) return null;
  return {
    id: last.id,
    name: last.name,
    dose: last.dose,
    times: last.times,
    reason: last.reason,
    startedOn: dayFromDate(last.startedOn),
    replacesId: last.replacesId,
    updatedAt: last.updatedAt,
  };
}

function appliesOn(row: MedicationDayRow, date: string): boolean {
  const start = dayFromDate(row.startedOn);
  const end = row.endedOn ? dayFromDate(row.endedOn) : null;
  return start <= date && (end === null || end >= date);
}

function chainsOf(rows: MedicationDayRow[]): MedicationDayRow[][] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const roots = rows.filter(
    (row) => !row.replacesId || !byId.has(row.replacesId),
  );
  return roots.map((root) => {
    const chain = [root];
    let current = root;
    while (true) {
      const next = rows.find((row) => row.replacesId === current.id);
      if (!next) break;
      chain.push(next);
      current = next;
    }
    return chain;
  });
}

function ignoredFirstDay(
  version: MedicationDayRow,
  date: string,
  time: string,
  timeZone: string,
  dayDoses: DoseDayRow[],
): boolean {
  if (version.replacesId) return false;
  if (dayFromDate(version.startedOn) !== date) return false;
  if (dayDoses.some((dose) => dose.scheduledTime === time)) return false;
  const due = momentFromDiaryTime(date, time, timeZone);
  return due.getTime() < version.createdAt.getTime();
}

function uniqueTimes(times: string[]): string[] {
  return [...new Set(times)];
}

function byDue(a: DueDose, b: DueDose): number {
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return diaryMinutes(a.scheduledTime) - diaryMinutes(b.scheduledTime);
}

export function diaryTodayOf(timeZone: string, now: Date = new Date()): string {
  return diaryDayOf(now, timeZone);
}

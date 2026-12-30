import type { DiaryDayResponse } from '@repo/contracts';
import { diaryMinutes, localFromMoment } from '@repo/time';
import { formatSleepLength } from '@/lib/format';
import { browserTimeZone } from '@/hooks/use-today';

interface Props {
  date: string;
  today: string;
  day: DiaryDayResponse;
}

function sleepMinutes(day: DiaryDayResponse): number {
  return day.sleep.reduce(
    (sum, period) =>
      sum +
      Math.round(
        (new Date(period.wokeAt).getTime() - new Date(period.bedAt).getTime()) /
          60_000,
      ),
    0,
  );
}

/** Scheduled doses already recorded, or whose time has passed. */
function countedDue(day: DiaryDayResponse, date: string, today: string) {
  const nowMinutes = diaryMinutes(
    localFromMoment(new Date(), browserTimeZone()).time,
  );
  return day.due.filter((row) => {
    if (row.record) return true;
    if (date < today) return true;
    if (date > today) return false;
    return diaryMinutes(row.scheduledTime) <= nowMinutes;
  });
}

function medicationLine(
  day: DiaryDayResponse,
  date: string,
  today: string,
): string {
  const counted = countedDue(day, date, today);
  const taken = counted.filter((row) => row.record?.status === 'TAKEN').length;
  const whenNeeded = day.whenNeeded.reduce(
    (sum, row) => sum + row.records.length,
    0,
  );
  const parts: string[] = [];
  if (counted.length > 0) {
    parts.push(`${taken} of ${counted.length} doses taken`);
  }
  if (whenNeeded > 0) {
    parts.push(
      whenNeeded === 1 ? '1 when needed' : `${whenNeeded} when needed`,
    );
  }
  return parts.join(', ') || 'No doses recorded';
}

/** Read-only sleep and medication lines for the chosen calendar day. */
export function DaySummary({ date, today, day }: Props) {
  const minutes = sleepMinutes(day);

  return (
    <div className="space-y-1 text-sm text-gray-900">
      <p>
        {minutes === 0
          ? 'No sleep recorded'
          : `Slept ${formatSleepLength(minutes)}`}
      </p>
      <p>{medicationLine(day, date, today)}</p>
    </div>
  );
}

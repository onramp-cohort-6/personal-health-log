'use client';

import type { DiaryCalendarResponse } from '@repo/contracts';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  month: string;
  today: string;
  selected: string;
  days: DiaryCalendarResponse['days'];
  onSelect: (date: string) => void;
}

function daysInMonth(month: string): string[] {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length: last }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    return `${month}-${day}`;
  });
}

/** Monday-first weekday of a `YYYY-MM-DD` date, 0 for Monday. */
function mondayIndex(date: string): number {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return weekday === 0 ? 6 : weekday - 1;
}

function labelOf(date: string, count: number | undefined): string {
  const title = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
  if (!count) return title;
  return count === 1 ? `${title}, 1 entry` : `${title}, ${count} entries`;
}

/** A month of days, Monday first, with entry counts. Later days cannot be opened. */
export function MonthGrid({ month, today, selected, days, onSelect }: Props) {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const dates = daysInMonth(month);
  const pad = mondayIndex(dates[0]!);

  return (
    <div className="rounded-2xl border border-gray-300 bg-white p-3 shadow-sm">
      <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-medium text-gray-600">
        {WEEKDAYS.map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: pad }, (_, index) => (
          <div key={`pad-${index}`} />
        ))}
        {dates.map((date) => {
          const count = counts.get(date);
          const future = date > today;
          const isToday = date === today;
          const isSelected = date === selected;
          return (
            <button
              key={date}
              type="button"
              disabled={future}
              aria-label={labelOf(date, count)}
              aria-current={isToday ? 'date' : undefined}
              aria-pressed={isSelected}
              onClick={() => onSelect(date)}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center rounded-lg text-sm',
                future && 'text-gray-400',
                !future && 'hover:bg-primary-100',
                isToday && 'font-semibold text-primary-base',
                isSelected && 'bg-primary-100 ring-2 ring-primary-base',
              )}
            >
              <span>{Number(date.slice(8))}</span>
              {count ? (
                <span className="text-xs text-gray-600">{count}</span>
              ) : (
                <span className="h-4" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

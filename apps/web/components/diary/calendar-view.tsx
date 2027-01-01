'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  EARLIEST_MONTH,
  type DiaryCalendarResponse,
  type DiaryDayResponse,
  type EntryResponse,
  type SymptomResponse,
} from '@repo/contracts';
import { deleteEntry } from '@/hooks/use-entries';
import { formatDiaryDay } from '@/lib/format';
import { toastError } from '@/lib/toast-error';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import { DaySummary } from '@/components/diary/day-summary';
import { EntryList } from '@/components/diary/entry-list';
import { EntryPanel } from '@/components/diary/entry-panel';
import { MonthGrid } from '@/components/diary/month-grid';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  calendar: DiaryCalendarResponse;
  /** Missing while the chosen day loads, or when that failed */
  day: DiaryDayResponse | undefined;
  dayLoading: boolean;
  symptoms: SymptomResponse[];
  reloadDay: () => Promise<unknown>;
  reloadCounts: () => Promise<unknown>;
  onSelectDate: (date: string) => void;
  onSelectMonth: (month: string) => void;
}

function shiftMonth(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const next = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthTitle(month: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T12:00:00Z`));
}

function dayHref(clinicId: string, date: string, today: string) {
  const base = `/clinics/${clinicId}/diary`;
  return date === today ? base : `${base}?date=${date}`;
}

/** A month grid, then the chosen day's summary and entries. */
export function CalendarView({
  clinicId,
  date,
  today,
  calendar,
  day,
  dayLoading,
  symptoms,
  reloadDay,
  reloadCounts,
  onSelectDate,
  onSelectMonth,
}: Props) {
  const month = date.slice(0, 7);
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const thisMonth = today.slice(0, 7);
  const [editing, setEditing] = useState<EntryResponse | null>(null);
  const [deleting, setDeleting] = useState<EntryResponse | null>(null);
  const [removing, setRemoving] = useState(false);

  const confirmDelete = async () => {
    if (removing || !deleting) return;
    setRemoving(true);
    try {
      await deleteEntry(clinicId, deleting.id, reloadDay, reloadCounts);
      setDeleting(null);
    } catch (error) {
      toastError(error);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Previous month"
          disabled={month <= EARLIEST_MONTH}
          onClick={() => onSelectMonth(previous)}
        >
          <ChevronLeft />
        </Button>
        <p className="min-w-40 text-center text-lg font-semibold text-gray-900">
          {monthTitle(month)}
        </p>
        {month >= thisMonth ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled
            aria-label="Next month"
          >
            <ChevronRight />
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Next month"
            onClick={() => onSelectMonth(next)}
          >
            <ChevronRight />
          </Button>
        )}
      </div>
      <MonthGrid
        month={month}
        today={today}
        selected={date}
        days={calendar.days}
        onSelect={onSelectDate}
      />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">
            {formatDiaryDay(date, today)}
          </h2>
          <Link
            href={dayHref(clinicId, date, today)}
            className={buttonVariants({ variant: 'outline' })}
          >
            Open day
          </Link>
        </div>
        {dayLoading && <Skeleton className="h-24 rounded-2xl" />}
        {day && (
          <>
            <DaySummary date={date} today={today} day={day} />
            <EntryList
              entries={day.entries}
              heading="Entries"
              emptyDescription="Open the day to add one."
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          </>
        )}
      </div>
      <EntryPanel
        clinicId={clinicId}
        entry={editing}
        symptoms={symptoms}
        reloadDay={reloadDay}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this entry?"
        description="This cannot be undone."
        confirmLabel="Delete"
        confirming={removing}
        onConfirm={confirmDelete}
        onOpenChange={(open) => {
          if (!open && !removing) setDeleting(null);
        }}
      />
    </div>
  );
}

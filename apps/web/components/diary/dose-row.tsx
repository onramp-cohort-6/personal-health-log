'use client';

import type { DateField, DueDose, WhenNeededDose } from '@repo/contracts';
import { localFromMoment } from '@repo/time';
import { Button } from '@/components/ui/button';

export function medicationLabel(name: string, dose: string | null) {
  return dose ? `${name} ${dose}` : name;
}

export function takenLabel(
  takenAt: DateField,
  localDate: string,
  timeZone: string,
) {
  const moment = new Date(takenAt);
  const { date, time } = localFromMoment(moment, timeZone);
  if (date === localDate) return time;
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone,
  }).format(moment);
  return `${weekday} ${time}`;
}

interface DueProps {
  row: DueDose;
  date: string;
  today: string;
  busy: boolean;
  onTaken: (row: DueDose) => void;
  onSkipped: (row: DueDose) => void;
}

/** One scheduled time: Not recorded, or the saved answer. */
export function DueDoseRow({
  row,
  date,
  today,
  busy,
  onTaken,
  onSkipped,
}: DueProps) {
  const label = medicationLabel(row.name, row.dose);
  const status = row.record
    ? row.record.status === 'SKIPPED'
      ? 'Skipped'
      : `Taken at ${takenLabel(row.record.takenAt!, date, row.record.timeZone)}`
    : 'Not recorded';

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
      <div>
        <p className="text-sm font-medium text-gray-900">
          {label}, due {row.scheduledTime}
        </p>
        <p className="text-sm text-gray-600">{status}</p>
      </div>
      {date === today && !row.record && (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            disabled={busy}
            aria-label={`Taken ${label} ${row.scheduledTime}`}
            onClick={() => onTaken(row)}
          >
            Taken
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={`Skipped ${label} ${row.scheduledTime}`}
            onClick={() => onSkipped(row)}
          >
            Skipped
          </Button>
        </div>
      )}
    </li>
  );
}

interface NeededProps {
  row: WhenNeededDose;
  date: string;
  today: string;
  busy: boolean;
  onRecord: (row: WhenNeededDose) => void;
}

/** One when-needed medication, with each recorded dose. */
export function WhenNeededRow({
  row,
  date,
  today,
  busy,
  onRecord,
}: NeededProps) {
  const label = medicationLabel(row.name, row.dose);

  return (
    <li className="space-y-2 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-gray-900">{label}</p>
        {date === today && row.canRecord && (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            aria-label={`Record ${label}`}
            onClick={() => onRecord(row)}
          >
            Record dose
          </Button>
        )}
      </div>
      {row.records.map((record) => (
        <p key={record.id} className="pl-1 text-sm text-gray-600">
          Taken at {takenLabel(record.takenAt, date, record.timeZone)}
        </p>
      ))}
    </li>
  );
}

'use client';

import type { DateField, DueDose, WhenNeededDose } from '@repo/contracts';
import { localFromMoment } from '@repo/time';
import { Button } from '@/components/ui/button';
import type { MedicationAction } from '@/components/diary/medication-actions';
import { MedicationMenu } from '@/components/diary/medication-menu';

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
  onEdit: (row: DueDose) => void;
  onUndo: (row: DueDose) => void;
  onMedicationAction: (action: MedicationAction) => void;
}

/** One scheduled time: Not recorded, or the saved answer. */
export function DueDoseRow({
  row,
  date,
  today,
  busy,
  onTaken,
  onSkipped,
  onEdit,
  onUndo,
  onMedicationAction,
}: DueProps) {
  const label = medicationLabel(row.name, row.dose);
  const status = row.record
    ? row.record.status === 'SKIPPED'
      ? 'Skipped'
      : `Taken at ${takenLabel(row.record.takenAt!, date, row.record.timeZone)}`
    : 'Not recorded';

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
      <div className="min-w-0 break-words">
        <p className="text-sm font-medium text-gray-900">
          {label}, due {row.scheduledTime}
        </p>
        {!row.record && row.instructions && (
          <p className="text-sm text-gray-600">{row.instructions}</p>
        )}
        <p className="text-sm text-gray-600">{status}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {row.record ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Edit ${label} ${row.scheduledTime}`}
              onClick={() => onEdit(row)}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Undo ${label} ${row.scheduledTime}`}
              onClick={() => onUndo(row)}
            >
              Undo
            </Button>
          </>
        ) : (
          <>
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
          </>
        )}
        <MedicationMenu
          row={row}
          date={date}
          today={today}
          onAction={onMedicationAction}
        />
      </div>
    </li>
  );
}

interface NeededProps {
  row: WhenNeededDose;
  date: string;
  today: string;
  busy: boolean;
  onRecord: (row: WhenNeededDose) => void;
  onEdit: (row: WhenNeededDose, recordId: string) => void;
  onUndo: (row: WhenNeededDose, recordId: string) => void;
  onMedicationAction: (action: MedicationAction) => void;
}

/** One when-needed medication, with each recorded dose. */
export function WhenNeededRow({
  row,
  date,
  today,
  busy,
  onRecord,
  onEdit,
  onUndo,
  onMedicationAction,
}: NeededProps) {
  const label = medicationLabel(row.name, row.dose);

  return (
    <li className="space-y-2 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 break-words">
          <p className="text-sm font-medium text-gray-900">{label}</p>
          {row.canRecord && row.instructions && (
            <p className="text-sm text-gray-600">{row.instructions}</p>
          )}
        </div>
        <div className="flex items-center gap-1">
          {row.canRecord && (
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
          <MedicationMenu
            row={row}
            date={date}
            today={today}
            onAction={onMedicationAction}
          />
        </div>
      </div>
      {row.records.map((record) => (
        <div
          key={record.id}
          className="flex items-center justify-between gap-3 pl-1"
        >
          <p className="text-sm text-gray-600">
            Taken at {takenLabel(record.takenAt, date, record.timeZone)}
          </p>
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Edit ${label} dose`}
              onClick={() => onEdit(row, record.id)}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Undo ${label} dose`}
              onClick={() => onUndo(row, record.id)}
            >
              Undo
            </Button>
          </div>
        </div>
      ))}
    </li>
  );
}

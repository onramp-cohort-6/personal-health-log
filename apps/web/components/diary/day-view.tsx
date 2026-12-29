'use client';

import { useState } from 'react';
import type {
  DiaryDayResponse,
  EntryResponse,
  SymptomResponse,
} from '@repo/contracts';
import { deleteEntry } from '@/hooks/use-entries';
import { toastError } from '@/lib/toast-error';
import { DateNavigator } from '@/components/diary/date-navigator';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import { EntryForm } from '@/components/diary/entry-form';
import { EntryList } from '@/components/diary/entry-list';
import { EntryPanel } from '@/components/diary/entry-panel';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  day: DiaryDayResponse;
  symptoms: SymptomResponse[];
  reloadDay: () => Promise<unknown>;
  onSaved: (savedDate: string) => void;
}

/** The day's cards, in the order of the design. Sleep and medications come later. */
export function DayView({
  clinicId,
  date,
  today,
  day,
  symptoms,
  reloadDay,
  onSaved,
}: Props) {
  const [editing, setEditing] = useState<EntryResponse | null>(null);
  const [deleting, setDeleting] = useState<EntryResponse | null>(null);
  const [removing, setRemoving] = useState(false);

  const confirmDelete = async () => {
    if (!deleting || removing) return;
    setRemoving(true);
    try {
      await deleteEntry(clinicId, deleting.id, reloadDay);
      setDeleting(null);
    } catch (error) {
      toastError(error);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-5">
      <DateNavigator clinicId={clinicId} date={date} today={today} />
      <EntryForm
        clinicId={clinicId}
        date={date}
        today={today}
        symptoms={symptoms}
        onSaved={onSaved}
        reloadDay={reloadDay}
      />
      <EntryList
        entries={day.entries}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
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

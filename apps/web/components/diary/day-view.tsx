'use client';

import { useEffect, useState } from 'react';
import type {
  DiaryDayResponse,
  EntryResponse,
  SleepResponse,
  SymptomResponse,
} from '@repo/contracts';
import { deleteEntry } from '@/hooks/use-entries';
import { deleteSleep } from '@/hooks/use-sleep';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { DateNavigator } from '@/components/diary/date-navigator';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import { EntryForm } from '@/components/diary/entry-form';
import { EntryList } from '@/components/diary/entry-list';
import { EntryPanel } from '@/components/diary/entry-panel';
import { MedicationsCard } from '@/components/diary/medications-card';
import { SleepCard } from '@/components/diary/sleep-card';
import { SleepDialog } from '@/components/diary/sleep-dialog';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  day: DiaryDayResponse;
  symptoms: SymptomResponse[];
  reloadDay: () => Promise<unknown>;
  onSaved: (savedDate: string) => void;
  highlightedId?: string | null;
  /** Scrolls to the highlighted entry again when it changes */
  reopened?: number;
  onBackToResults?: () => void;
}

/** The day's cards, in the order of the design. */
export function DayView({
  clinicId,
  date,
  today,
  day,
  symptoms,
  reloadDay,
  onSaved,
  highlightedId,
  reopened,
  onBackToResults,
}: Props) {
  const [editing, setEditing] = useState<EntryResponse | null>(null);
  const [deleting, setDeleting] = useState<EntryResponse | null>(null);
  const [removing, setRemoving] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [editingSleep, setEditingSleep] = useState<SleepResponse | null>(null);
  const [deletingSleep, setDeletingSleep] = useState<SleepResponse | null>(
    null,
  );

  useEffect(() => {
    if (!highlightedId) return;
    document
      .getElementById(`entry-${highlightedId}`)
      ?.scrollIntoView({ block: 'center' });
  }, [highlightedId, reopened]);

  const confirmDelete = async () => {
    if (removing || (!deleting && !deletingSleep)) return;
    setRemoving(true);
    try {
      if (deleting) {
        await deleteEntry(clinicId, deleting.id, reloadDay);
        setDeleting(null);
      } else if (deletingSleep) {
        await deleteSleep(clinicId, deletingSleep.id, reloadDay);
        setDeletingSleep(null);
      }
    } catch (error) {
      toastError(error);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-5">
      {onBackToResults && (
        <Button type="button" variant="ghost" onClick={onBackToResults}>
          Back to results
        </Button>
      )}
      <DateNavigator clinicId={clinicId} date={date} today={today} />
      <EntryForm
        clinicId={clinicId}
        date={date}
        today={today}
        symptoms={symptoms}
        onSaved={onSaved}
        reloadDay={reloadDay}
      />
      <SleepCard
        periods={day.sleep}
        onAdd={() => {
          setEditingSleep(null);
          setSleepOpen(true);
        }}
        onEdit={(period) => {
          setEditingSleep(period);
          setSleepOpen(true);
        }}
        onDelete={setDeletingSleep}
      />
      <SleepDialog
        clinicId={clinicId}
        date={date}
        today={today}
        open={sleepOpen}
        period={editingSleep}
        reloadDay={reloadDay}
        onOpenChange={(open) => {
          setSleepOpen(open);
          if (!open) setEditingSleep(null);
        }}
      />
      <MedicationsCard
        clinicId={clinicId}
        date={date}
        today={today}
        day={day}
        reloadDay={reloadDay}
      />
      <EntryList
        entries={day.entries}
        highlightedId={highlightedId}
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
        open={deleting !== null || deletingSleep !== null}
        title={deletingSleep ? 'Delete this sleep?' : 'Delete this entry?'}
        description="This cannot be undone."
        confirmLabel="Delete"
        confirming={removing}
        onConfirm={confirmDelete}
        onOpenChange={(open) => {
          if (!open && !removing) {
            setDeleting(null);
            setDeletingSleep(null);
          }
        }}
      />
    </div>
  );
}

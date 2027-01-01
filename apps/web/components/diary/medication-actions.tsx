'use client';

import { useState } from 'react';
import type { DueDose, MedicationListResponse } from '@repo/contracts';
import { momentFromDiaryTime } from '@repo/time';
import { deleteMedication, stopMedication } from '@/hooks/use-medications';
import { browserTimeZone } from '@/hooks/use-today';
import { toastError } from '@/lib/toast-error';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import { medicationLabel } from '@/components/diary/dose-row';
import { MedicationDialog } from '@/components/diary/medication-dialog';

/** What the menu and the dialogs need. A due or when-needed dose fits too. */
export type ManagedMedication = Pick<
  DueDose,
  'medicationId' | 'name' | 'dose' | 'current' | 'canDelete'
>;

/** What the patient chose to do, and to which medication */
export type MedicationAction =
  | { kind: 'add' }
  | { kind: 'edit' | 'stop' | 'delete'; row: ManagedMedication };

interface Props {
  clinicId: string;
  date: string;
  today: string;
  /** Today's doses, to warn about one that is not recorded */
  due: DueDose[];
  /** Everything the patient takes, to warn before adding one twice */
  medications: MedicationListResponse['medications'] | undefined;
  /** Why that list is missing, and how to load it again */
  listError?: Error;
  reloadList?: () => Promise<unknown>;
  action: MedicationAction | null;
  reload: () => Promise<unknown>;
  onClose: () => void;
}

function stopText(row: ManagedMedication, due: DueDose[], today: string) {
  const missed = due.filter(
    (item) =>
      item.current?.id === row.current?.id &&
      item.record === null &&
      momentFromDiaryTime(today, item.scheduledTime, browserTimeZone()) <
        new Date(),
  );
  const removed =
    row.canDelete &&
    row.current?.startedOn === today &&
    row.current.replacesId === null;
  return [
    "Nothing more will be due from now on. You can't undo this.",
    missed[0]
      ? `Today's ${missed[0].scheduledTime} dose isn't recorded. If you took it, record it first.`
      : null,
    removed
      ? 'This medication started today, so without a recorded dose it will be removed from your diary.'
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** The dialogs to add, edit, stop and delete, for the diary and the list. */
export function MedicationActions({
  clinicId,
  date,
  today,
  due,
  medications,
  listError,
  reloadList,
  action,
  reload,
  onClose,
}: Props) {
  const [busy, setBusy] = useState(false);
  const row = action && 'row' in action ? action.row : null;

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
      onClose();
    }
  };
  const close = (open: boolean) => {
    if (!open && !busy) onClose();
  };

  return (
    <>
      <MedicationDialog
        clinicId={clinicId}
        date={date}
        today={today}
        open={action?.kind === 'add' || action?.kind === 'edit'}
        current={action?.kind === 'edit' ? action.row.current : null}
        due={due}
        medications={medications}
        listError={listError}
        reloadList={reloadList}
        reloadDay={reload}
        onOpenChange={close}
      />
      <ConfirmDialog
        open={action?.kind === 'stop'}
        title={row ? `Stop ${medicationLabel(row.name, row.dose)}?` : 'Stop?'}
        description={row ? stopText(row, due, today) : ''}
        confirmLabel="Stop"
        confirming={busy}
        onConfirm={() => {
          const id = row?.current?.id;
          if (!id) return;
          void run(() =>
            stopMedication(
              clinicId,
              id,
              { timeZone: browserTimeZone() },
              reload,
            ),
          );
        }}
        onOpenChange={close}
      />
      <ConfirmDialog
        open={action?.kind === 'delete'}
        title="Delete this medication?"
        description="This removes every version. This cannot be undone."
        confirmLabel="Delete"
        confirming={busy}
        onConfirm={() => {
          if (!row) return;
          void run(() => deleteMedication(clinicId, row.medicationId, reload));
        }}
        onOpenChange={close}
      />
    </>
  );
}

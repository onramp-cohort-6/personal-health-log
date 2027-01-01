'use client';

import { useState } from 'react';
import type {
  DateField,
  DiaryDayResponse,
  DoseStatus,
  DueDose,
  WhenNeededDose,
} from '@repo/contracts';
import {
  diaryToday,
  isMoreThanFourHoursEarly,
  localFromMoment,
  momentFromDiaryTime,
  momentFromDoseTime,
  nextDay,
  previousDay,
} from '@repo/time';
import {
  deleteDose,
  recordDueDose,
  recordWhenNeededDose,
  updateDose,
} from '@/hooks/use-doses';
import { deleteMedication, stopMedication } from '@/hooks/use-medications';
import { browserTimeZone } from '@/hooks/use-today';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import {
  DoseDialog,
  type DoseDialogState,
} from '@/components/diary/dose-dialog';
import {
  DueDoseRow,
  WhenNeededRow,
  medicationLabel,
} from '@/components/diary/dose-row';
import { EarlyDoseDialog } from '@/components/diary/early-dose-dialog';
import { MedicationDialog } from '@/components/diary/medication-dialog';

type Row = DueDose | WhenNeededDose;

interface Props {
  clinicId: string;
  date: string;
  today: string;
  day: DiaryDayResponse;
  reloadDay: () => Promise<unknown>;
}

function nowParts() {
  return localFromMoment(new Date(), browserTimeZone());
}

function nextMorningOf(takenAt: DateField, date: string, timeZone: string) {
  const parts = localFromMoment(new Date(takenAt), timeZone);
  return parts.date !== date && parts.time >= '04:00';
}

/**
 * The time to save for a dose ticked now. A page left open past 4 am still
 * shows the day before, so the time then belongs to the next morning. Null
 * when the page is older than that, and only the patient knows the time.
 */
function takenNow(date: string) {
  const now = nowParts();
  if (diaryToday(browserTimeZone()) === date) {
    return { time: now.time, nextMorning: false };
  }
  return now.date === nextDay(date)
    ? { time: now.time, nextMorning: true }
    : null;
}

function defaultTakenTime(
  scheduledTime: string | null,
  date: string,
  today: string,
) {
  if (date !== today) return scheduledTime ?? '';
  const now = nowParts().time;
  if (!scheduledTime) return now;
  const due = momentFromDoseTime(date, scheduledTime, browserTimeZone());
  return due > new Date() ? now : scheduledTime;
}

function undoText(row: DueDose | WhenNeededDose) {
  if (!row.replacedBy) return '';
  if ('scheduledTime' in row && row.replacedBy.dose !== row.dose) {
    return `You changed to ${row.replacedBy.dose ?? 'no dose'} that day, so it can't be recorded as ${row.dose ?? 'no dose'} again. If you only need to correct it, use Edit instead.`;
  }
  if ('scheduledTime' in row) {
    return `You changed the times that day, so it can't be recorded at ${row.scheduledTime} again. If you only need to correct it, use Edit instead.`;
  }
  return `You changed this medication that day, so this dose can't be recorded again. If you only need to correct it, use Edit instead.`;
}

function stopText(row: Row, due: DueDose[], today: string) {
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

/** Due doses, when-needed doses, and adding a medication. */
export function MedicationsCard({
  clinicId,
  date,
  today,
  day,
  reloadDay,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [medOpen, setMedOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Row['current']>(null);
  const [doseDialog, setDoseDialog] = useState<DoseDialogState | null>(null);
  const [doseSave, setDoseSave] = useState<
    | ((value: {
        status: DoseStatus;
        time: string;
        nextMorning: boolean;
      }) => Promise<boolean>)
    | null
  >(null);
  const [early, setEarly] = useState<DueDose | null>(null);
  const [undoing, setUndoing] = useState<{
    id: string;
    title: string;
    description: string;
  } | null>(null);
  const [stopping, setStopping] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);

  /** Answers whether it worked, so that a dialog can stay open if not */
  const run = async (work: () => Promise<void>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (error) {
      toastError(error);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveDue = (
    row: DueDose,
    localDate: string,
    status: DoseStatus,
    time?: string,
    nextMorning?: boolean,
  ) =>
    run(() =>
      recordDueDose(
        clinicId,
        row.medicationId,
        {
          localDate,
          timeZone: browserTimeZone(),
          scheduledTime: row.scheduledTime,
          status,
          ...(status === 'TAKEN' ? { time, nextMorning } : {}),
        },
        reloadDay,
      ),
    );

  const openDoseDialog = (
    state: DoseDialogState,
    save: (value: {
      status: DoseStatus;
      time: string;
      nextMorning: boolean;
    }) => Promise<boolean>,
  ) => {
    setDoseSave(() => save);
    setDoseDialog(state);
  };

  const takeDue = (row: DueDose) => {
    const taken = date === today ? takenNow(date) : null;
    if (!taken) {
      openDoseDialog(
        {
          title: `Taken ${medicationLabel(row.name, row.dose)}`,
          description: `Due ${row.scheduledTime}. Enter the time it was taken.`,
          scheduledTime: row.scheduledTime,
          status: 'TAKEN',
          time: row.scheduledTime,
          nextMorning: false,
          askStatus: false,
          date,
          timeZone: browserTimeZone(),
        },
        (value) => saveDue(row, date, 'TAKEN', value.time, value.nextMorning),
      );
      return;
    }
    const now = new Date();
    if (
      isMoreThanFourHoursEarly(date, row.scheduledTime, now, browserTimeZone())
    ) {
      setEarly(row);
      return;
    }
    void saveDue(row, date, 'TAKEN', taken.time, taken.nextMorning);
  };

  const recordNeeded = (row: WhenNeededDose) => {
    const saveDate = date === today ? diaryToday(browserTimeZone()) : date;
    if (date !== today) {
      openDoseDialog(
        {
          title: `Record ${medicationLabel(row.name, row.dose)}`,
          description: 'Enter the time it was taken.',
          scheduledTime: null,
          status: 'TAKEN',
          time: '',
          nextMorning: false,
          askStatus: false,
          date,
          timeZone: browserTimeZone(),
        },
        (value) =>
          run(() =>
            recordWhenNeededDose(
              clinicId,
              row.medicationId,
              {
                localDate: saveDate,
                timeZone: browserTimeZone(),
                time: value.time,
                nextMorning: value.nextMorning,
              },
              reloadDay,
            ),
          ),
      );
      return;
    }
    void run(() =>
      recordWhenNeededDose(
        clinicId,
        row.medicationId,
        {
          localDate: saveDate,
          timeZone: browserTimeZone(),
          time: nowParts().time,
        },
        reloadDay,
      ),
    );
  };

  const askUndo = (
    row: DueDose | WhenNeededDose,
    id: string,
    title: string,
  ) => {
    if (!row.replacedBy) {
      void run(() => deleteDose(clinicId, id, reloadDay));
      return;
    }
    setUndoing({ id, title, description: undoText(row) });
  };

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg font-semibold text-gray-900">
          Medications
        </CardTitle>
        <Button
          type="button"
          onClick={() => {
            setEditingMed(null);
            setMedOpen(true);
          }}
        >
          Add medication
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">Due this day</h3>
          {day.due.length === 0 ? (
            <p className="text-sm text-gray-600">Nothing due this day</p>
          ) : (
            <ul className="divide-y divide-gray-300 rounded-xl border border-gray-300">
              {day.due.map((row) => (
                <DueDoseRow
                  key={`${row.medicationId}-${row.scheduledTime}-${row.record?.id ?? 'due'}`}
                  row={row}
                  date={date}
                  today={today}
                  busy={busy}
                  onTaken={takeDue}
                  onSkipped={(item) => void saveDue(item, date, 'SKIPPED')}
                  onEdit={(item) =>
                    openDoseDialog(
                      {
                        title: `Edit ${medicationLabel(item.name, item.dose)}`,
                        description: `Due ${item.scheduledTime}.`,
                        scheduledTime: item.scheduledTime,
                        status: item.record?.status ?? 'TAKEN',
                        time: item.record?.takenAt
                          ? localFromMoment(
                              new Date(item.record.takenAt),
                              item.record.timeZone,
                            ).time
                          : defaultTakenTime(item.scheduledTime, date, today),
                        nextMorning: item.record?.takenAt
                          ? nextMorningOf(
                              item.record.takenAt,
                              date,
                              item.record.timeZone,
                            )
                          : false,
                        askStatus: true,
                        date,
                        timeZone: item.record?.timeZone ?? browserTimeZone(),
                      },
                      (value) =>
                        run(() =>
                          updateDose(
                            clinicId,
                            item.record!.id,
                            {
                              status: value.status,
                              ...(value.status === 'TAKEN'
                                ? {
                                    time: value.time,
                                    nextMorning: value.nextMorning,
                                  }
                                : {}),
                            },
                            reloadDay,
                          ),
                        ),
                    )
                  }
                  onUndo={(item) =>
                    askUndo(
                      item,
                      item.record!.id,
                      `Undo this ${item.dose ?? item.name} dose?`,
                    )
                  }
                  onEditMedication={(item) => {
                    setEditingMed(item.current);
                    setMedOpen(true);
                  }}
                  onStop={setStopping}
                  onDelete={setDeleting}
                />
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">When needed</h3>
          {day.whenNeeded.length === 0 ? (
            <p className="text-sm text-gray-600">No when-needed medications</p>
          ) : (
            <ul className="divide-y divide-gray-300 rounded-xl border border-gray-300">
              {day.whenNeeded.map((row) => (
                <WhenNeededRow
                  key={row.medicationId}
                  row={row}
                  date={date}
                  today={today}
                  busy={busy}
                  onRecord={recordNeeded}
                  onEdit={(item, recordId) => {
                    const record = item.records.find((r) => r.id === recordId)!;
                    openDoseDialog(
                      {
                        title: `Edit ${medicationLabel(item.name, item.dose)}`,
                        description:
                          'A when-needed dose can only change its time.',
                        scheduledTime: null,
                        status: 'TAKEN',
                        time: localFromMoment(
                          new Date(record.takenAt),
                          record.timeZone,
                        ).time,
                        nextMorning: nextMorningOf(
                          record.takenAt,
                          date,
                          record.timeZone,
                        ),
                        askStatus: false,
                        date,
                        timeZone: record.timeZone,
                      },
                      (value) =>
                        run(() =>
                          updateDose(
                            clinicId,
                            recordId,
                            {
                              status: 'TAKEN',
                              time: value.time,
                              nextMorning: value.nextMorning,
                            },
                            reloadDay,
                          ),
                        ),
                    );
                  }}
                  onUndo={(item, recordId) =>
                    askUndo(item, recordId, 'Undo this dose?')
                  }
                  onEditMedication={(item) => {
                    setEditingMed(item.current);
                    setMedOpen(true);
                  }}
                  onStop={setStopping}
                  onDelete={setDeleting}
                />
              ))}
            </ul>
          )}
        </section>
      </CardContent>
      <MedicationDialog
        clinicId={clinicId}
        date={date}
        today={today}
        open={medOpen}
        current={editingMed}
        due={day.due}
        reloadDay={reloadDay}
        onOpenChange={(open) => {
          setMedOpen(open);
          if (!open) setEditingMed(null);
        }}
      />
      <DoseDialog
        state={doseDialog}
        saving={busy}
        onOpenChange={(open) => {
          if (!open) {
            setDoseDialog(null);
            setDoseSave(null);
          }
        }}
        onSave={async (value) => {
          if (!(await doseSave?.(value))) return;
          setDoseDialog(null);
          setDoseSave(null);
        }}
      />
      <EarlyDoseDialog
        clinicId={clinicId}
        date={date}
        row={early}
        onOpenChange={(open) => {
          if (!open) setEarly(null);
        }}
        onTonight={() => {
          const row = early;
          setEarly(null);
          if (!row) return;
          const taken = takenNow(date);
          if (taken) {
            void saveDue(row, date, 'TAKEN', taken.time, taken.nextMorning);
          } else {
            takeDue(row);
          }
        }}
        onLastNight={(row) => {
          setEarly(null);
          openDoseDialog(
            {
              title: `Last night's ${medicationLabel(row.name, row.dose)}`,
              description: `Due ${row.scheduledTime}. Enter the time it was taken.`,
              scheduledTime: row.scheduledTime,
              status: 'TAKEN',
              time: row.scheduledTime,
              nextMorning: false,
              askStatus: false,
              date: previousDay(date),
              timeZone: browserTimeZone(),
            },
            (value) =>
              saveDue(
                row,
                previousDay(date),
                'TAKEN',
                value.time,
                value.nextMorning,
              ),
          );
        }}
      />
      <ConfirmDialog
        open={undoing !== null}
        title={undoing?.title ?? 'Undo this dose?'}
        description={undoing?.description ?? ''}
        confirmLabel="Undo"
        confirming={busy}
        onConfirm={() => {
          const id = undoing?.id;
          setUndoing(null);
          if (id) void run(() => deleteDose(clinicId, id, reloadDay));
        }}
        onOpenChange={(open) => {
          if (!open && !busy) setUndoing(null);
        }}
      />
      <ConfirmDialog
        open={stopping !== null}
        title={
          stopping
            ? `Stop ${medicationLabel(stopping.name, stopping.dose)}?`
            : 'Stop this medication?'
        }
        description={stopping ? stopText(stopping, day.due, today) : ''}
        confirmLabel="Stop"
        confirming={busy}
        onConfirm={() => {
          const row = stopping;
          setStopping(null);
          if (row?.current) {
            void run(() =>
              stopMedication(
                clinicId,
                row.current!.id,
                { timeZone: browserTimeZone() },
                reloadDay,
              ),
            );
          }
        }}
        onOpenChange={(open) => {
          if (!open && !busy) setStopping(null);
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this medication?"
        description="This removes every version. This cannot be undone."
        confirmLabel="Delete"
        confirming={busy}
        onConfirm={() => {
          const row = deleting;
          setDeleting(null);
          if (row) {
            void run(() =>
              deleteMedication(clinicId, row.medicationId, reloadDay),
            );
          }
        }}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      />
    </Card>
  );
}

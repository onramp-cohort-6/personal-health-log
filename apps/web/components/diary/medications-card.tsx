'use client';

import { useState } from 'react';
import type {
  DiaryDayResponse,
  DoseStatus,
  DueDose,
  WhenNeededDose,
} from '@repo/contracts';
import { diaryToday, localFromMoment } from '@repo/time';
import { recordDueDose, recordWhenNeededDose } from '@/hooks/use-doses';
import { browserTimeZone } from '@/hooks/use-today';
import { toastError } from '@/lib/toast-error';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DueDoseRow, WhenNeededRow } from '@/components/diary/dose-row';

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

/** Due doses and when-needed doses. Recording on a past day waits for later. */
export function MedicationsCard({
  clinicId,
  date,
  today,
  day,
  reloadDay,
}: Props) {
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };

  const saveDue = (row: DueDose, status: DoseStatus) =>
    run(() =>
      recordDueDose(
        clinicId,
        row.medicationId,
        {
          localDate: date,
          timeZone: browserTimeZone(),
          scheduledTime: row.scheduledTime,
          status,
          ...(status === 'TAKEN' ? { time: nowParts().time } : {}),
        },
        reloadDay,
      ),
    );

  const recordNeeded = (row: WhenNeededDose) => {
    const timeZone = browserTimeZone();
    void run(() =>
      recordWhenNeededDose(
        clinicId,
        row.medicationId,
        {
          localDate: diaryToday(timeZone),
          timeZone,
          time: nowParts().time,
        },
        reloadDay,
      ),
    );
  };

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-gray-900">
          Medications
        </CardTitle>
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
                  onTaken={(item) => void saveDue(item, 'TAKEN')}
                  onSkipped={(item) => void saveDue(item, 'SKIPPED')}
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
                />
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

'use client';

import { useState } from 'react';
import type { MedicationListResponse } from '@repo/contracts';
import { useDiaryDay } from '@/hooks/use-diary-day';
import { useMedications } from '@/hooks/use-medications';
import { useToday } from '@/hooks/use-today';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import {
  MedicationActions,
  type MedicationAction,
} from '@/components/diary/medication-actions';
import { MedicationItem } from '@/components/diary/medication-item';
import { PageHeader } from '@/components/page-header';

interface Props {
  clinicId: string;
  clinicName: string;
}

type Medication = MedicationListResponse['medications'][number];

const isCurrent = ({ versions }: Medication) => versions[0]?.endedOn === null;

/** Everything the patient takes or took. Doses are recorded in the diary. */
export function MedicationsPage({ clinicId, clinicName }: Props) {
  const today = useToday();
  const { medications, error, isLoading, mutate } = useMedications(clinicId);
  // To warn about doses that are not recorded. Only Edit and Stop wait for it
  const {
    day,
    error: dayError,
    mutate: reloadDay,
  } = useDiaryDay(clinicId, today);
  const [action, setAction] = useState<MedicationAction | null>(null);

  const section = (title: string, shown: Medication[]) => (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <ul
        aria-label={title}
        className="divide-y divide-gray-300 rounded-2xl border border-gray-300 bg-white"
      >
        {shown.map((medication) => (
          <MedicationItem
            key={medication.versions.at(-1)!.id}
            today={today}
            medication={medication}
            waiting={!day}
            onAction={setAction}
          />
        ))}
      </ul>
    </section>
  );
  const current = medications?.filter(isCurrent) ?? [];
  const stopped = medications?.filter((item) => !isCurrent(item)) ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Medications"
        description={`${clinicName} · Only you can see what you take.`}
        action={
          <Button
            type="button"
            disabled={!medications}
            onClick={() => setAction({ kind: 'add' })}
          >
            Add medication
          </Button>
        }
      />
      {error && (
        <p role="alert" className="text-sm text-error">
          {error.message}
        </p>
      )}
      {dayError && !day && current.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-error">
            Today&apos;s doses did not load. You need them to edit or stop a
            medication.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void reloadDay()}
          >
            Try again
          </Button>
        </div>
      )}
      {isLoading && <Skeleton className="h-56 rounded-2xl" />}
      {medications && current.length === 0 && (
        <Empty className="border border-gray-300 bg-white">
          <EmptyHeader>
            <EmptyTitle>You take nothing at the moment</EmptyTitle>
            <EmptyDescription>
              Add what you take, then record each dose in your diary.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {current.length > 0 && section('Taking now', current)}
      {stopped.length > 0 && section('Stopped', stopped)}
      <MedicationActions
        clinicId={clinicId}
        date={today}
        today={today}
        due={day?.due ?? []}
        medications={medications}
        action={action}
        reload={() => Promise.all([mutate(), reloadDay()])}
        onClose={() => setAction(null)}
      />
    </div>
  );
}

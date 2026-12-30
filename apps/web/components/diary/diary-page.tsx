'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDiaryDay } from '@/hooks/use-diary-day';
import { useSymptoms } from '@/hooks/use-symptoms';
import { useToday } from '@/hooks/use-today';
import { PageHeader } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { DayView } from '@/components/diary/day-view';

interface Props {
  clinicId: string;
  clinicName: string;
}

function diaryHref(clinicId: string, date: string, today: string) {
  const base = `/clinics/${clinicId}/diary`;
  return date === today ? base : `${base}?date=${date}`;
}

/** The diary header, and the day taken from the address. */
export function DiaryPage({ clinicId, clinicName }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const today = useToday();
  const requested = search.get('date');
  const seenToday = useRef(today);
  const date = requested && requested <= today ? requested : today;

  useEffect(() => {
    if (requested && requested > today) {
      router.replace(diaryHref(clinicId, today, today));
    }
  }, [clinicId, requested, router, today]);

  useEffect(() => {
    if (today === seenToday.current) return;
    const previousToday = seenToday.current;
    seenToday.current = today;
    if (!requested || requested === previousToday) {
      router.replace(diaryHref(clinicId, today, today));
    }
  }, [clinicId, requested, router, today]);

  const { day, isLoading, error, mutate } = useDiaryDay(clinicId, date);
  const {
    symptoms,
    isLoading: symptomsLoading,
    mutate: reloadSymptoms,
  } = useSymptoms(clinicId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Diary" description={clinicName} />
      {isLoading || symptomsLoading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : day ? (
        <DayView
          clinicId={clinicId}
          date={date}
          today={today}
          day={day}
          symptoms={symptoms ?? []}
          reloadDay={() => Promise.all([mutate(), reloadSymptoms()])}
          onSaved={() => undefined}
        />
      ) : null}
    </div>
  );
}

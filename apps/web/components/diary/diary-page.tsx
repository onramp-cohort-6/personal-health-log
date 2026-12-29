'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, NotebookPen } from 'lucide-react';
import { useDiaryCalendar } from '@/hooks/use-diary-calendar';
import { useDiaryDay } from '@/hooks/use-diary-day';
import { useSymptoms } from '@/hooks/use-symptoms';
import { useToday } from '@/hooks/use-today';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CalendarView } from '@/components/diary/calendar-view';
import { DayView } from '@/components/diary/day-view';

interface Props {
  clinicId: string;
  clinicName: string;
}

function diaryHref(
  clinicId: string,
  date: string,
  today: string,
  view: 'day' | 'calendar' = 'day',
) {
  const params = new URLSearchParams();
  if (date !== today) params.set('date', date);
  if (view === 'calendar') params.set('view', 'calendar');
  const query = params.toString();
  const base = `/clinics/${clinicId}/diary`;
  return query ? `${base}?${query}` : base;
}

function clampDate(month: string, day: string, today: string): string {
  const last = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
  const wanted = `${month}-${day.padStart(2, '0')}`;
  const lastDate = `${month}-${String(last).padStart(2, '0')}`;
  const date = wanted > lastDate ? lastDate : wanted;
  return date > today ? today : date;
}

/** The diary header, and the day or month taken from the address. */
export function DiaryPage({ clinicId, clinicName }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const today = useToday();
  const requested = search.get('date');
  const view = search.get('view') === 'calendar' ? 'calendar' : 'day';
  const seenToday = useRef(today);
  const date = requested && requested <= today ? requested : today;
  const month = date.slice(0, 7);

  useEffect(() => {
    if (requested && requested > today) {
      router.replace(diaryHref(clinicId, today, today, view));
    }
  }, [clinicId, requested, router, today, view]);

  useEffect(() => {
    if (today === seenToday.current) return;
    const previousToday = seenToday.current;
    seenToday.current = today;
    if (!requested || requested === previousToday) {
      router.replace(diaryHref(clinicId, today, today, view));
    }
  }, [clinicId, requested, router, today, view]);

  const { day, isLoading, error, mutate } = useDiaryDay(clinicId, date);
  const {
    calendar,
    isLoading: calendarLoading,
    error: calendarError,
    mutate: reloadCounts,
  } = useDiaryCalendar(clinicId, view === 'calendar' ? month : null);
  const {
    symptoms,
    isLoading: symptomsLoading,
    mutate: reloadSymptoms,
  } = useSymptoms(clinicId);

  const loading =
    isLoading || symptomsLoading || (view === 'calendar' && calendarLoading);
  const loadError = error ?? (view === 'calendar' ? calendarError : undefined);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Diary"
        description={clinicName}
        action={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={view === 'calendar' ? 'Show day' : 'Show calendar'}
            onClick={() =>
              router.push(
                diaryHref(
                  clinicId,
                  date,
                  today,
                  view === 'calendar' ? 'day' : 'calendar',
                ),
              )
            }
          >
            {view === 'calendar' ? <NotebookPen /> : <CalendarDays />}
          </Button>
        }
      />
      {loading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : loadError ? (
        <p className="text-sm text-error">{loadError.message}</p>
      ) : view === 'calendar' && calendar && day ? (
        <CalendarView
          clinicId={clinicId}
          date={date}
          today={today}
          calendar={calendar}
          day={day}
          symptoms={symptoms ?? []}
          reloadDay={() => Promise.all([mutate(), reloadSymptoms()])}
          reloadCounts={() => reloadCounts()}
          onSelectDate={(next) =>
            router.push(diaryHref(clinicId, next, today, 'calendar'))
          }
          onSelectMonth={(nextMonth) =>
            router.push(
              diaryHref(
                clinicId,
                clampDate(nextMonth, date.slice(8), today),
                today,
                'calendar',
              ),
            )
          }
        />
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

'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, NotebookPen } from 'lucide-react';
import type { EntryResponse } from '@repo/contracts';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useDiaryCalendar } from '@/hooks/use-diary-calendar';
import { useDiaryDay } from '@/hooks/use-diary-day';
import { useDiarySearch } from '@/hooks/use-diary-search';
import { useSymptoms } from '@/hooks/use-symptoms';
import { useToday } from '@/hooks/use-today';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { CalendarView } from '@/components/diary/calendar-view';
import { DayView } from '@/components/diary/day-view';
import { SearchResults } from '@/components/diary/search-results';

interface Props {
  clinicId: string;
  clinicName: string;
}

function diaryHref(
  clinicId: string,
  date: string,
  today: string,
  view: 'day' | 'calendar' = 'day',
  entryId?: string,
) {
  const params = new URLSearchParams();
  if (date !== today) params.set('date', date);
  if (view === 'calendar') params.set('view', 'calendar');
  if (entryId) params.set('entry', entryId);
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

/** The diary header, search, and the day or month taken from the address. */
export function DiaryPage({ clinicId, clinicName }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const today = useToday();
  const requested = search.get('date');
  const view = search.get('view') === 'calendar' ? 'calendar' : 'day';
  const highlightedId = search.get('entry');
  const seenToday = useRef(today);
  const date = requested && requested <= today ? requested : today;
  const month = date.slice(0, 7);
  const [query, setQuery] = useState('');
  const [showingResults, setShowingResults] = useState(false);
  // Counts up when the entry in the address is opened again from the results
  const [reopened, setReopened] = useState(0);
  const words = useDebouncedValue(query.trim(), 300);
  const searching = showingResults && words.length > 0;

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

  useEffect(() => {
    setShowingResults(query.trim().length > 0);
  }, [query]);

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
    error: symptomsError,
    mutate: reloadSymptoms,
  } = useSymptoms(clinicId);
  const {
    entries,
    nextCursor,
    isLoading: searchLoading,
    isLoadingMore,
    error: searchError,
    loadMore,
  } = useDiarySearch(clinicId, searching ? words : '');

  // The calendar stays on the page while the chosen day loads
  const loading =
    symptomsLoading || (view === 'calendar' ? calendarLoading : isLoading);
  const loadError = error ?? (view === 'calendar' ? calendarError : undefined);

  const openEntry = (entry: EntryResponse) => {
    setShowingResults(false);
    if (entry.id === highlightedId) setReopened((count) => count + 1);
    router.push(diaryHref(clinicId, entry.localDate, today, 'day', entry.id));
  };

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
            onClick={() => {
              setQuery('');
              setShowingResults(false);
              router.push(
                diaryHref(
                  clinicId,
                  date,
                  today,
                  view === 'calendar' ? 'day' : 'calendar',
                ),
              );
            }}
          >
            {view === 'calendar' ? <NotebookPen /> : <CalendarDays />}
          </Button>
        }
      />
      <div className="space-y-2">
        <Label htmlFor="diary-search">Search</Label>
        <Input
          id="diary-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="A word, a symptom or a mood"
        />
      </div>
      {!searching ? null : searchLoading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : searchError ? (
        <p className="text-sm text-error">{searchError.message}</p>
      ) : (
        <SearchResults
          today={today}
          entries={entries}
          hasMore={nextCursor !== null}
          loadingMore={isLoadingMore}
          onOpen={openEntry}
          onMore={() => void loadMore()}
        />
      )}
      {/* Hidden, not removed, so a half-written entry is still there after */}
      <div hidden={searching} className="space-y-6">
        {loadError && <p className="text-sm text-error">{loadError.message}</p>}
        {symptomsError && !symptoms && !loadError && (
          <p className="text-sm text-error">
            The symptoms did not load. Reload the page to choose from them.
          </p>
        )}
        {loading ? (
          <Skeleton className="h-56 rounded-2xl" />
        ) : view === 'calendar' && calendar ? (
          <CalendarView
            clinicId={clinicId}
            date={date}
            today={today}
            calendar={calendar}
            day={day}
            dayLoading={isLoading}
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
        ) : view === 'day' && day ? (
          <DayView
            key={date} // so a half-written entry is never saved on another day
            clinicId={clinicId}
            date={date}
            today={today}
            day={day}
            symptoms={symptoms ?? []}
            reloadDay={() => Promise.all([mutate(), reloadSymptoms()])}
            onSaved={() => undefined}
            highlightedId={highlightedId}
            reopened={reopened}
            onBackToResults={
              query.trim()
                ? () => {
                    setShowingResults(true);
                    router.push(diaryHref(clinicId, date, today, view));
                  }
                : undefined
            }
          />
        ) : null}
      </div>
    </div>
  );
}

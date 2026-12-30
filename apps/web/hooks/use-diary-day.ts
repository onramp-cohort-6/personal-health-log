'use client';

import useSWR from 'swr';
import type { DiaryDayResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';
import { browserTimeZone } from '@/hooks/use-today';

/**
 * One diary day. Pass null to skip the request: the API refuses anyone who
 * is not a patient there. Reloads when the patient comes back to the page.
 */
export function useDiaryDay(clinicId: string | null, date: string | null) {
  const timeZone = browserTimeZone();
  const { data, error, isLoading, mutate } = useSWR<
    DiaryDayResponse,
    Error,
    [string, string] | null
  >(
    clinicId && date
      ? [
          `/diary/days/${date}?timeZone=${encodeURIComponent(timeZone)}`,
          clinicId,
        ]
      : null,
    clinicFetcher,
    { revalidateOnFocus: true },
  );

  return {
    day: data,
    isLoading,
    error,
    mutate,
  };
}

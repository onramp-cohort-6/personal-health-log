'use client';

import useSWR from 'swr';
import type { DiaryCalendarResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * Entry counts for one month. Pass null to skip the request: the Day view
 * does not need them, and the API refuses anyone who is not a patient.
 */
export function useDiaryCalendar(
  clinicId: string | null,
  month: string | null,
) {
  const { data, error, isLoading, mutate } = useSWR<
    DiaryCalendarResponse,
    Error,
    [string, string] | null
  >(
    clinicId && month
      ? [`/diary/calendar?month=${encodeURIComponent(month)}`, clinicId]
      : null,
    clinicFetcher,
    { revalidateOnFocus: true },
  );

  return {
    calendar: data,
    isLoading,
    error,
    mutate,
  };
}

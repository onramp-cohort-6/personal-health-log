'use client';

import useSWR from 'swr';
import type { EntryListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * The signed-in patient's own diary entries at one clinic. Pass null to skip
 * the request: the API refuses anyone who is not a patient there.
 */
export function useEntries(clinicId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<
    EntryListResponse,
    Error,
    [string, string] | null
  >(clinicId ? ['/entries', clinicId] : null, clinicFetcher);

  return {
    entries: data?.entries,
    isLoading,
    error,
    mutate,
  };
}

'use client';

import useSWR from 'swr';
import type { EntryListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * The diary entries the signed-in user may see at one clinic: a patient's own
 * entries, or a doctor's assigned patients' shared entries. Pass null to skip
 * the request.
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

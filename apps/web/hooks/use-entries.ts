'use client';

import useSWR from 'swr';
import type { EntryCreateRequest, EntryListResponse } from '@repo/contracts';
import { ApiError, apiPost, clinicFetcher } from '@/lib/api';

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

/** Saves a new entry, then reloads the day. Reloads also when no answer arrives. */
export async function createEntry(
  clinicId: string,
  body: EntryCreateRequest,
  reloadDay: () => Promise<unknown>,
) {
  try {
    await apiPost('/entries', body, clinicId);
    await reloadDay();
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) await reloadDay();
    throw error;
  }
}

'use client';

import useSWR from 'swr';
import type {
  EntryCreateRequest,
  EntryListResponse,
  EntryUpdateRequest,
} from '@repo/contracts';
import { ApiError, apiDelete, apiPost, apiPut, clinicFetcher } from '@/lib/api';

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

/** Reloads the day after a save, and also when no answer arrives. */
async function afterSave(
  save: () => Promise<unknown>,
  reloadDay: () => Promise<unknown>,
) {
  try {
    await save();
    await reloadDay();
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) await reloadDay();
    throw error;
  }
}

/** Saves a new entry, then reloads the day. */
export async function createEntry(
  clinicId: string,
  body: EntryCreateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPost('/entries', body, clinicId), reloadDay);
}

/** Replaces an entry, then reloads the day. */
export async function updateEntry(
  clinicId: string,
  id: string,
  body: EntryUpdateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPut(`/entries/${id}`, body, clinicId), reloadDay);
}

/** Deletes an entry, then reloads the day. */
export async function deleteEntry(
  clinicId: string,
  id: string,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiDelete(`/entries/${id}`, clinicId), reloadDay);
}

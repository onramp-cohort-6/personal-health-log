import type { EntryCreateRequest, EntryUpdateRequest } from '@repo/contracts';
import { ApiError, apiDelete, apiPost, apiPut } from '@/lib/api';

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

/** Deletes an entry, then reloads the day and, on the calendar, the counts. */
export async function deleteEntry(
  clinicId: string,
  id: string,
  reloadDay: () => Promise<unknown>,
  reloadCounts?: () => Promise<unknown>,
) {
  await afterSave(
    () => apiDelete(`/entries/${id}`, clinicId),
    async () => {
      await reloadDay();
      if (reloadCounts) await reloadCounts();
    },
  );
}

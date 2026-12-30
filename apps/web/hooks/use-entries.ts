import type { EntryCreateRequest, EntryUpdateRequest } from '@repo/contracts';
import { afterSave } from '@/lib/after-save';
import { apiDelete, apiPost, apiPut } from '@/lib/api';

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

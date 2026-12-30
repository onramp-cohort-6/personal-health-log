import type { SleepCreateRequest, SleepUpdateRequest } from '@repo/contracts';
import { ApiError, apiDelete, apiPost, apiPut } from '@/lib/api';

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

/** Saves a new sleep period, then reloads the day. */
export async function createSleep(
  clinicId: string,
  body: SleepCreateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPost('/sleep', body, clinicId), reloadDay);
}

/** Replaces a sleep period, then reloads the day. */
export async function updateSleep(
  clinicId: string,
  id: string,
  body: SleepUpdateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPut(`/sleep/${id}`, body, clinicId), reloadDay);
}

/** Deletes a sleep period, then reloads the day. */
export async function deleteSleep(
  clinicId: string,
  id: string,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiDelete(`/sleep/${id}`, clinicId), reloadDay);
}

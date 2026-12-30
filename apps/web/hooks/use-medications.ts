import type {
  MedicationCreateRequest,
  MedicationStopRequest,
  MedicationUpdateRequest,
} from '@repo/contracts';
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

/** Adds a medication, then reloads the day. */
export async function createMedication(
  clinicId: string,
  body: MedicationCreateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPost('/medications', body, clinicId), reloadDay);
}

/** Corrects or changes a medication, then reloads the day. */
export async function updateMedication(
  clinicId: string,
  id: string,
  body: MedicationUpdateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(
    () => apiPut(`/medications/${id}`, body, clinicId),
    reloadDay,
  );
}

/** Stops a medication, then reloads the day. */
export async function stopMedication(
  clinicId: string,
  id: string,
  body: MedicationStopRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(
    () => apiPost(`/medications/${id}/stop`, body, clinicId),
    reloadDay,
  );
}

/** Deletes a medication with no recorded doses, then reloads the day. */
export async function deleteMedication(
  clinicId: string,
  id: string,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiDelete(`/medications/${id}`, clinicId), reloadDay);
}

import type {
  DoseDueRequest,
  DoseUpdateRequest,
  DoseWhenNeededRequest,
} from '@repo/contracts';
import { afterSave } from '@/lib/after-save';
import { apiDelete, apiPost, apiPut } from '@/lib/api';

/** Records a due dose, then reloads the day. */
export async function recordDueDose(
  clinicId: string,
  medicationId: string,
  body: DoseDueRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(
    () => apiPut(`/medications/${medicationId}/doses/due`, body, clinicId),
    reloadDay,
  );
}

/** Records a when-needed dose, then reloads the day. */
export async function recordWhenNeededDose(
  clinicId: string,
  medicationId: string,
  body: DoseWhenNeededRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(
    () => apiPost(`/medications/${medicationId}/doses`, body, clinicId),
    reloadDay,
  );
}

/** Corrects a recorded dose, then reloads the day. */
export async function updateDose(
  clinicId: string,
  id: string,
  body: DoseUpdateRequest,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiPut(`/doses/${id}`, body, clinicId), reloadDay);
}

/** Undoes a recorded dose, then reloads the day. */
export async function deleteDose(
  clinicId: string,
  id: string,
  reloadDay: () => Promise<unknown>,
) {
  await afterSave(() => apiDelete(`/doses/${id}`, clinicId), reloadDay);
}

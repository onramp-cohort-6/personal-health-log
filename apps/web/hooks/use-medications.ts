'use client';

import useSWR from 'swr';
import type {
  MedicationCreateRequest,
  MedicationListResponse,
  MedicationStopRequest,
  MedicationUpdateRequest,
} from '@repo/contracts';
import { afterSave } from '@/lib/after-save';
import { apiDelete, apiPost, apiPut, clinicFetcher } from '@/lib/api';

/**
 * Every medication of the patient at one clinic, current and stopped. Pass
 * null to skip the request.
 */
export function useMedications(clinicId: string | null) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    MedicationListResponse,
    Error,
    [string, string] | null
  >(clinicId ? ['/medications', clinicId] : null, clinicFetcher, {
    revalidateOnFocus: true,
    // Always load on opening: a dose recorded a second ago changes the list
    dedupingInterval: 0,
  });
  return {
    medications: data?.medications,
    error,
    isLoading,
    /** True while a fetch is in flight, including a refresh of cached data */
    isValidating,
    mutate,
  };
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

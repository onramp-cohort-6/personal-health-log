'use client';

import useSWR from 'swr';
import type { PatientListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * The signed-in doctor's patients at one clinic. Pass null to skip the
 * request.
 */
export function usePatients(clinicId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<
    PatientListResponse,
    Error,
    [string, string] | null
  >(clinicId ? ['/patients', clinicId] : null, clinicFetcher);

  return {
    patients: data?.patients,
    isLoading,
    error,
    mutate,
  };
}

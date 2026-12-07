'use client';

import useSWR from 'swr';
import type { PatientListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * The signed-in doctor's patients at one clinic
 */
export function usePatients(clinicId: string) {
  const { data, error, isLoading, mutate } = useSWR<
    PatientListResponse,
    Error,
    [string, string]
  >(['/patients', clinicId], clinicFetcher);

  return {
    patients: data?.patients,
    isLoading,
    error,
    mutate,
  };
}

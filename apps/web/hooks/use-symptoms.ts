'use client';

import useSWR from 'swr';
import type { SymptomListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * Symptom names for the chips: the library first, then the patient's own.
 * Pass null to skip the request.
 */
export function useSymptoms(clinicId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<
    SymptomListResponse,
    Error,
    [string, string] | null
  >(clinicId ? ['/symptoms', clinicId] : null, clinicFetcher);

  return {
    symptoms: data?.symptoms,
    isLoading,
    error,
    mutate,
  };
}

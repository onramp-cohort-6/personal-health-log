'use client';

import useSWR from 'swr';
import type { MembershipListResponse } from '@repo/contracts';

/**
 * The clinics the signed-in user can act in, with their roles at each
 */
export function useClinics() {
  const { data, error, isLoading, isValidating, mutate } =
    useSWR<MembershipListResponse>('/clinics');

  return {
    memberships: data?.memberships,
    isLoading,
    /** True while a fetch is in flight, including a refresh of cached data */
    isValidating,
    error,
    mutate,
  };
}

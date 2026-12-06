'use client';

import useSWR from 'swr';
import type { MembershipListResponse } from '@repo/contracts';

/**
 * The clinics the signed-in user can act in, with their roles at each
 */
export function useClinics() {
  const { data, error, isLoading, mutate } =
    useSWR<MembershipListResponse>('/clinics');

  return {
    memberships: data?.memberships,
    isLoading,
    error,
    mutate,
  };
}

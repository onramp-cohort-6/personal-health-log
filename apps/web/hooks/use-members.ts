'use client';

import useSWRInfinite from 'swr/infinite';
import type { MemberListResponse } from '@repo/contracts';
import { clinicFetcher } from '@/lib/api';

/**
 * The active members of one clinic, for its admins, a page at a time. Pass
 * null to skip the request.
 */
export function useMembers(clinicId: string | null) {
  const { data, error, isLoading, isValidating, setSize, mutate } =
    useSWRInfinite<MemberListResponse, Error>(
      (_index: number, previous: MemberListResponse | null) => {
        if (!clinicId || previous?.nextCursor === null) return null;
        const query = previous ? `?cursor=${previous.nextCursor}` : '';
        return [`/members${query}`, clinicId];
      },
      clinicFetcher,
      {
        // Someone may have joined while the admin was away, on any page shown
        revalidateOnFocus: true,
        focusThrottleInterval: 30_000,
        revalidateAll: true,
      },
    );

  return {
    members: data?.flatMap((page) => page.members),
    /** Every member of the clinic, also those not loaded yet */
    total: data?.[0]?.total,
    hasMore: data ? data[data.length - 1]!.nextCursor !== null : false,
    loadMore: () => setSize((size) => size + 1),
    /** Loads every page shown again */
    refresh: () => mutate(),
    isLoading,
    isValidating,
    error,
  };
}

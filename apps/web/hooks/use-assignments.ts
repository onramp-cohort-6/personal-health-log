'use client';

import useSWR from 'swr';
import type {
  AssignmentListResponse,
  AssignmentUpdateRequest,
} from '@repo/contracts';
import { apiPatch, clinicFetcher } from '@/lib/api';

/** Who one member can be assigned to, for the clinic's admins. */
export function useAssignments(clinicId: string, memberId: string) {
  const path = `/members/${memberId}/assignments`;
  const { data, error, isLoading, mutate } = useSWR<
    AssignmentListResponse,
    Error,
    [string, string]
  >([path, clinicId], clinicFetcher);

  return {
    options: data?.options,
    isLoading,
    error,
    update: async (changes: AssignmentUpdateRequest) => {
      const saved = await apiPatch<AssignmentListResponse>(
        path,
        changes,
        clinicId,
      );
      await mutate(saved, { revalidate: false });
    },
  };
}

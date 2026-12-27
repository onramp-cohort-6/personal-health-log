'use client';

import useSWR from 'swr';
import type {
  InvitationCreateRequest,
  InvitationListResponse,
  InvitationResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, clinicFetcher } from '@/lib/api';

/**
 * The invitations of one clinic that nobody has accepted yet, and what its
 * admins can do with them. Each action also refreshes the list.
 */
export function useInvitations(clinicId: string) {
  const { data, error, isLoading, mutate } = useSWR<
    InvitationListResponse,
    Error,
    [string, string]
  >(['/invitations', clinicId], clinicFetcher);

  return {
    invitations: data?.invitations,
    isLoading,
    error,
    invite: async (invitation: InvitationCreateRequest) => {
      await apiPost<InvitationResponse>('/invitations', invitation, clinicId);
      await mutate();
    },
    resend: async (id: string) => {
      await apiPost<InvitationResponse>(
        `/invitations/${id}/resend`,
        undefined,
        clinicId,
      );
      await mutate();
    },
    cancel: async (id: string) => {
      await apiDelete(`/invitations/${id}`, clinicId);
      await mutate();
    },
  };
}

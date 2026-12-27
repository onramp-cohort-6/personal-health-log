'use client';

import useSWR from 'swr';
import type {
  InvitationPreviewResponse,
  MembershipResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';

/** The invitation behind an emailed link. Pass null when there is no token. */
export function useInvitation(token: string | null) {
  const { data, error, mutate } = useSWR<
    InvitationPreviewResponse,
    ApiError,
    [string, string] | null
  >(
    token ? ['/invitations/preview', token] : null,
    // A POST, so the token stays out of URLs and logs
    ([endpoint, value]) => apiPost(endpoint, { token: value }),
    // The answer changes once it is accepted, and the page is leaving by then
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  return {
    invitation: data,
    error,
    retry: () => mutate(),
    accept: () => apiPost<MembershipResponse>('/invitations/accept', { token }),
  };
}

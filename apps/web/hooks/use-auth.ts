'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { apiPost, ApiError } from '@/lib/api';
import { clearStoredClinicId } from '@/lib/active-clinic';
import { announceAuthChange } from '@/lib/auth-channel';
import type {
  InvitationRegisterRequest,
  InvitationRegisterResponse,
  LogoutResponse,
  MagicLinkRequest,
  MagicLinkResponse,
  MagicLinkVerifyRequest,
  MagicLinkVerifyResponse,
  UserResponse,
} from '@repo/contracts';

interface UseUserOptions {
  redirectOnUnauthenticated?: boolean;
}

interface UseUserReturn {
  user: UserResponse | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: ApiError | undefined;
  mutate: () => void;
}

// Routes where we should NOT redirect on 401
const AUTH_ROUTES = ['/login', '/auth', '/invite'];

function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function useUser(options: UseUserOptions = {}): UseUserReturn {
  const { redirectOnUnauthenticated = true } = options;
  const router = useRouter();
  const pathname = usePathname();
  const { data, error, isLoading, mutate } = useSWR<UserResponse, ApiError>(
    '/auth/me',
    // Keep trying while the API can't be reached; a real answer (401) is final
    { shouldRetryOnError: (err) => !(err instanceof ApiError) },
  );

  // Redirect to login if session is invalid (401 Unauthorized)
  // Skip redirect if already on an auth route
  useEffect(() => {
    if (
      redirectOnUnauthenticated &&
      error?.status === 401 &&
      !isAuthRoute(pathname)
    ) {
      router.replace('/login');
    }
  }, [error, redirectOnUnauthenticated, router, pathname]);

  return {
    user: data,
    isLoading,
    isAuthenticated: !!data && !error,
    error,
    mutate,
  };
}

export function useAuth() {
  const router = useRouter();
  const { mutate } = useSWRConfig();

  // Forget every cached response: they belong to the previous account
  const clearCache = useCallback(
    () => mutate(() => true, undefined, { revalidate: false }),
    [mutate],
  );

  // A new session may be a different account. Other tabs reload as that one.
  const onSignedIn = useCallback(async () => {
    await clearCache();
    clearStoredClinicId();
    announceAuthChange();
  }, [clearCache]);

  const requestMagicLink = useCallback(async (data: MagicLinkRequest) => {
    return apiPost<MagicLinkResponse>('/auth/magic-link', data);
  }, []);

  const verifyMagicLink = useCallback(
    async (data: MagicLinkVerifyRequest) => {
      const result = await apiPost<MagicLinkVerifyResponse>(
        '/auth/magic-link/verify',
        data,
      );
      await onSignedIn();
      return result;
    },
    [onSignedIn],
  );

  /** Creates an account for an invited person, who is then signed in. */
  const registerWithInvitation = useCallback(
    async (data: InvitationRegisterRequest) => {
      const result = await apiPost<InvitationRegisterResponse>(
        '/auth/register/invitation',
        data,
      );
      await onSignedIn();
      return result;
    },
    [onSignedIn],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost<LogoutResponse>('/auth/logout');
    } catch (error) {
      // 401: the session was already gone, and the API has dropped the cookie
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    } finally {
      await clearCache();
      clearStoredClinicId();
      announceAuthChange(); // other tabs reload and land on the login page
      router.replace('/login');
    }
  }, [clearCache, router]);

  return {
    requestMagicLink,
    verifyMagicLink,
    registerWithInvitation,
    logout,
  };
}

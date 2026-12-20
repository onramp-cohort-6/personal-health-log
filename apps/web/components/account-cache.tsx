'use client';

import { useEffect } from 'react';
import { SWRConfig } from 'swr';
import { useUser } from '@/hooks/use-auth';
import { onAuthChangeElsewhere } from '@/lib/auth-channel';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Each signed-in account gets its own SWR cache, keyed by user ID, so one
 * account's clinical data can never show under another. Nothing below renders
 * until /auth/me says who is signed in.
 */
export function AccountCache({ children }: { children: React.ReactNode }) {
  const { user } = useUser();

  // Another tab signed in or out: reload, so this tab shows the right account
  useEffect(() => onAuthChangeElsewhere(() => window.location.reload()), []);

  if (!user) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  return (
    <SWRConfig key={user.id} value={{ provider: () => new Map() }}>
      {children}
    </SWRConfig>
  );
}

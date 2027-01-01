'use client';

import Link from 'next/link';
import { useActiveClinic } from '@/hooks/use-active-clinic';
import { useClinics } from '@/hooks/use-clinics';
import { clinicHome } from '@/lib/active-clinic';
import { Button, buttonVariants } from '@/components/ui/button';

/**
 * Shown on a clinic page the signed-in user has no role for: the page is
 * there, but not for them (403). Links back to their own clinic. When the
 * clinics did not load, their role is not known, so it says that instead.
 */
export function NoAccess() {
  const { active, memberships } = useActiveClinic();
  const { error, mutate } = useClinics();
  const home = active ?? memberships?.[0];

  if (error && !memberships) {
    return (
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 py-16 text-center">
        <p role="alert" className="text-sm text-error">
          {error.message}
        </p>
        <Button type="button" onClick={() => void mutate()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 py-16 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium uppercase tracking-wider text-gray-500">
          403
        </p>
        <h1 className="text-3xl font-bold text-gray-900">
          You don&apos;t have access to this page
        </h1>
        <p className="text-sm text-gray-500">
          Your role at this clinic doesn&apos;t include it, or you aren&apos;t a
          member of this clinic.
        </p>
      </div>
      <Link
        href={home ? clinicHome(home) : '/dashboard'}
        className={buttonVariants()}
      >
        Go to your clinic
      </Link>
    </div>
  );
}

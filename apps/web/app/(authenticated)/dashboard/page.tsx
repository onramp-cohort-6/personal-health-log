'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUser } from '@/hooks/use-auth';
import { useActiveClinic } from '@/hooks/use-active-clinic';
import { clinicHome } from '@/lib/active-clinic';
import { formatRoles } from '@/lib/format';
import { hasClinicsPage } from '@/lib/navigation';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const linkClass =
  'text-sm font-medium text-primary-base underline-offset-4 hover:underline';

/**
 * Where sign-in lands. Doctors at several clinics choose one. Everyone else
 * goes straight to the clinic last used in this browser, or their first
 * clinic, and changes clinic from the header.
 */
export default function DashboardPage() {
  const router = useRouter();
  const { user } = useUser();
  const { active, memberships, isValidating } = useActiveClinic();
  // Wait for a fresh list: a cached one may belong to the previous user
  const ready = !isValidating && memberships !== undefined;
  const choose = hasClinicsPage(memberships);

  useEffect(() => {
    if (ready && !choose && active) router.replace(clinicHome(active));
  }, [ready, choose, active, router]);

  if (ready && memberships.length === 0) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader
          title="No clinic yet"
          description="You are not a member of any clinic. Ask your clinic for an invitation."
        />
      </div>
    );
  }

  if (!ready || !choose) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Your clinics"
        description={`Welcome, ${user?.name}. Choose a clinic to work in.`}
      />

      <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
        <CardContent>
          <ul className="divide-y divide-gray-300">
            {memberships.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold text-gray-900">{m.clinic.name}</p>
                  <p className="text-sm text-gray-600">
                    {formatRoles(m.roles)}
                  </p>
                </div>
                <div className="flex gap-4">
                  {m.roles.includes('PATIENT') && (
                    <Link
                      href={`/clinics/${m.clinic.id}/diary`}
                      className={linkClass}
                    >
                      My diary
                    </Link>
                  )}
                  {m.roles.includes('DOCTOR') && (
                    <Link
                      href={`/clinics/${m.clinic.id}/patients`}
                      className={linkClass}
                    >
                      My patients
                    </Link>
                  )}
                  {m.roles.includes('ADMIN') && (
                    <Link
                      href={`/clinics/${m.clinic.id}/members`}
                      className={linkClass}
                    >
                      Members
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

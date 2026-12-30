'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useClinics } from '@/hooks/use-clinics';
import { clinicHome } from '@/lib/active-clinic';
import { Skeleton } from '@/components/ui/skeleton';
import { NoAccess } from '@/components/no-access';

/** The clinic address itself: send each role to its home page. */
export default function ClinicHomePage() {
  const { clinicId } = useParams<{ clinicId: string }>();
  const router = useRouter();
  const { memberships, isLoading } = useClinics();
  const membership = memberships?.find((m) => m.clinic.id === clinicId);

  useEffect(() => {
    if (membership) router.replace(clinicHome(membership));
  }, [membership, router]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  if (!membership) return <NoAccess />;

  return (
    <div className="mx-auto max-w-5xl">
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}

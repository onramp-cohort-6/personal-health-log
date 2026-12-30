'use client';

import { useParams } from 'next/navigation';
import { useClinics } from '@/hooks/use-clinics';
import { Skeleton } from '@/components/ui/skeleton';
import { NoAccess } from '@/components/no-access';
import { MedicationsPage } from '@/components/diary/medications-page';

export default function ClinicMedicationsPage() {
  const { clinicId } = useParams<{ clinicId: string }>();
  const { memberships, isLoading } = useClinics();
  const membership = memberships?.find((m) => m.clinic.id === clinicId);
  const isPatient = membership?.roles.includes('PATIENT') ?? false;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  // Part of the diary: only the patient reads it
  if (!isPatient) return <NoAccess />;

  return (
    <MedicationsPage clinicId={clinicId} clinicName={membership!.clinic.name} />
  );
}

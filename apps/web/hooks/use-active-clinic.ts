'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useClinics } from '@/hooks/use-clinics';
import { getStoredClinicId, storeClinicId } from '@/lib/active-clinic';

/**
 * The clinic the user is working in. On a /clinics/[clinicId] page it is that
 * clinic; elsewhere it is the clinic last opened in this browser, or the
 * user's first clinic. Only clinics the user belongs to are returned.
 */
export function useActiveClinic() {
  const params = useParams<{ clinicId?: string }>();
  const { memberships, isLoading, isValidating } = useClinics();
  const urlClinicId = params.clinicId;

  useEffect(() => {
    if (urlClinicId && memberships?.some((m) => m.clinic.id === urlClinicId)) {
      storeClinicId(urlClinicId);
    }
  }, [urlClinicId, memberships]);

  const wantedId = urlClinicId ?? getStoredClinicId();
  const active =
    memberships?.find((m) => m.clinic.id === wantedId) ??
    (urlClinicId ? undefined : memberships?.[0]);

  return { active, memberships, isLoading, isValidating };
}

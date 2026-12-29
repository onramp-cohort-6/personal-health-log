import type { MembershipResponse } from '@repo/contracts';

const STORAGE_KEY = 'phl:last-clinic';

/** The clinic the user last opened in this browser, if any */
export function getStoredClinicId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(STORAGE_KEY);
}

export function storeClinicId(clinicId: string): void {
  window.localStorage.setItem(STORAGE_KEY, clinicId);
}

export function clearStoredClinicId(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

/**
 * Where a clinic opens: the diary for patients, the patient list for
 * doctors (also those who are admins), the member list for other admins.
 */
export function clinicHome(membership: MembershipResponse): string {
  const base = `/clinics/${membership.clinic.id}`;
  if (membership.roles.includes('PATIENT')) return `${base}/diary`;
  if (membership.roles.includes('DOCTOR')) return `${base}/patients`;
  return `${base}/members`;
}

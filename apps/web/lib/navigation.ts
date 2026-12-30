import type { LucideIcon } from 'lucide-react';
import { BookOpen, Building2, Pill, Users, UsersRound } from 'lucide-react';
import type { MembershipResponse } from '@repo/contracts';

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
}

/**
 * The menu at the active clinic: the pages of every role the user has there,
 * so a doctor who is also an admin gets both. List only pages that exist.
 */
export function navItems(
  active: MembershipResponse | undefined,
  memberships: MembershipResponse[] = [],
): NavItem[] {
  const items: NavItem[] = [];
  if (active) {
    const base = `/clinics/${active.clinic.id}`;
    if (active.roles.includes('PATIENT')) {
      items.push({ title: 'Diary', url: `${base}/diary`, icon: BookOpen });
      items.push({
        title: 'Medications',
        url: `${base}/medications`,
        icon: Pill,
      });
    }
    if (active.roles.includes('DOCTOR')) {
      items.push({
        title: 'My patients',
        url: `${base}/patients`,
        icon: Users,
      });
    }
    if (active.roles.includes('ADMIN')) {
      items.push({
        title: 'Members',
        url: `${base}/members`,
        icon: UsersRound,
      });
    }
  }
  if (hasClinicsPage(memberships)) {
    items.push({ title: 'Your clinics', url: '/dashboard', icon: Building2 });
  }
  return items;
}

/** Doctors who work at several clinics choose one after signing in. */
export function hasClinicsPage(memberships: MembershipResponse[] = []) {
  return (
    memberships.length > 1 &&
    memberships.some((m) => m.roles.includes('DOCTOR'))
  );
}

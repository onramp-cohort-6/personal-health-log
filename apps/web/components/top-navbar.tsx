'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, LogOut } from 'lucide-react';
import { useAuth, useUser } from '@/hooks/use-auth';
import { useActiveClinic } from '@/hooks/use-active-clinic';
import { clinicHome } from '@/lib/active-clinic';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface NavItem {
  title: string;
  url: string;
}

function initials(name?: string | null, email?: string): string {
  const parts = name?.split(' ').filter(Boolean) ?? [];
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  if (parts.length === 1) return parts[0]![0]!.toUpperCase();
  return email?.charAt(0).toUpperCase() || 'U';
}

export function TopNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const { logout } = useAuth();
  const { active, memberships } = useActiveClinic();

  // Links for the user's roles at the active clinic
  const navItems: NavItem[] = [];
  // Doctors have a clinics list; patients only switch with the selector
  if (memberships?.some((m) => m.roles.includes('DOCTOR'))) {
    navItems.push({ title: 'Clinics', url: '/dashboard' });
  }
  if (active) {
    const base = `/clinics/${active.clinic.id}`;
    if (active.roles.includes('PATIENT')) {
      navItems.push({ title: 'Dashboard', url: base });
    }
    if (active.roles.includes('DOCTOR')) {
      navItems.push({ title: 'Patients', url: `${base}/patients` });
    }
  }
  navItems.push({ title: 'Settings', url: '/settings' });

  const changeClinic = (clinicId: string) => {
    const membership = memberships?.find((m) => m.clinic.id === clinicId);
    if (membership) router.push(clinicHome(membership));
  };

  return (
    <header className="sticky top-0 z-20 flex h-18 items-center gap-6 border-b border-gray-300 bg-white px-6 md:px-10">
      <Link
        href="/dashboard"
        className="flex shrink-0 items-center gap-2.5 text-lg font-bold text-primary-base"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-base">
          <Activity className="h-5 w-5 text-white" />
        </span>
        Health Log
      </Link>

      <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {navItems.map((item) => (
          <Link
            key={item.url}
            href={item.url}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors',
              pathname === item.url
                ? 'bg-primary-100 text-gray-900'
                : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
            )}
          >
            {item.title}
          </Link>
        ))}
      </nav>

      <div className="flex shrink-0 items-center gap-3">
        {memberships && memberships.length > 0 && (
          <Select value={active?.clinic.id} onValueChange={changeClinic}>
            <SelectTrigger
              aria-label="Clinic"
              className="h-11 w-44 rounded-lg border-2 border-gray-400 text-sm text-gray-900"
            >
              <SelectValue placeholder="Choose a clinic" />
            </SelectTrigger>
            <SelectContent align="end">
              {memberships.map((m) => (
                <SelectItem key={m.clinic.id} value={m.clinic.id}>
                  {m.clinic.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Account"
            className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-base"
          >
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary-100 text-sm font-semibold text-gray-900">
                {initials(user?.name, user?.email)}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-medium text-gray-900">{user?.name}</p>
              <p className="truncate text-xs text-gray-600">{user?.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => logout()}
              className="flex items-center gap-2 text-error focus:bg-error-light focus:text-error"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

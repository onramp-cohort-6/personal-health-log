'use client';

import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuth, useUser } from '@/hooks/use-auth';
import { useActiveClinic } from '@/hooks/use-active-clinic';
import { clinicHome } from '@/lib/active-clinic';
import { initials } from '@/lib/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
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
import { SidebarTrigger } from '@/components/ui/sidebar';

/** The bar above every page: menu button, clinic and account. */
export function AppHeader() {
  const router = useRouter();
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const { logout } = useAuth();
  const { active, memberships } = useActiveClinic();

  const changeClinic = (clinicId: string | null) => {
    const membership = memberships?.find((m) => m.clinic.id === clinicId);
    if (membership) router.push(clinicHome(membership));
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-gray-300 bg-white px-4 sm:px-6">
      <SidebarTrigger className="size-10 shrink-0" />
      {/* Takes the free space and shrinks first, so the account always fits */}
      <div className="flex min-w-0 flex-1 justify-end">
        {!!memberships?.length && (
          <Select
            value={active?.clinic.id ?? null}
            onValueChange={changeClinic}
            items={memberships.map((m) => ({
              value: m.clinic.id,
              label: m.clinic.name,
            }))}
          >
            <SelectTrigger
              aria-label="Clinic"
              className="w-full max-w-52 min-w-0 data-[size=default]:h-10"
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
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account"
          className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-primary-base focus-visible:outline-none"
        >
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary-100 text-sm font-semibold text-gray-900">
              {initials(user?.name || user?.email)}
            </AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-medium text-gray-900">{user?.name}</p>
              <p className="truncate text-xs text-gray-600">{user?.email}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="py-2.5"
            onClick={() => logout()}
          >
            <LogOut />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

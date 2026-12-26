'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity } from 'lucide-react';
import { useActiveClinic } from '@/hooks/use-active-clinic';
import { navItems } from '@/lib/navigation';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';

/** The side menu. On a phone it slides in over the page and closes itself. */
export function AppSidebar() {
  const pathname = usePathname();
  const { active, memberships } = useActiveClinic();
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);

  return (
    <Sidebar>
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border px-4">
        <Link
          href="/dashboard"
          onClick={close}
          className="flex items-center gap-2.5 text-lg font-bold whitespace-nowrap text-primary-base"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary-base">
            <Activity className="size-5 text-white" />
          </span>
          Health Log
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main">
          <SidebarGroup>
            <SidebarMenu>
              {navItems(active, memberships).map(
                ({ title, url, icon: Icon }) => {
                  const current = pathname === url;
                  return (
                    <SidebarMenuItem key={url}>
                      <SidebarMenuButton
                        isActive={current}
                        className="h-11 px-3"
                        render={
                          <Link
                            href={url}
                            onClick={close}
                            aria-current={current ? 'page' : undefined}
                          />
                        }
                      >
                        <Icon />
                        <span>{title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                },
              )}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}

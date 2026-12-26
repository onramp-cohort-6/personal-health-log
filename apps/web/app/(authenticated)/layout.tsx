import { AccountCache } from '@/components/account-cache';
import { AppHeader } from '@/components/app-header';
import { AppSidebar } from '@/components/app-sidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AccountCache>
      <SidebarProvider>
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader />
          <main className="flex-1 bg-gray-100 px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </div>
      </SidebarProvider>
    </AccountCache>
  );
}

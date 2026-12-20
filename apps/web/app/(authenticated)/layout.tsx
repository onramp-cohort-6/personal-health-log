import { TopNavbar } from '@/components/top-navbar';
import { AccountCache } from '@/components/account-cache';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AccountCache>
      <div className="flex min-h-screen flex-col">
        <TopNavbar />
        <main className="flex-1 bg-gray-50 px-6 py-8">{children}</main>
      </div>
    </AccountCache>
  );
}

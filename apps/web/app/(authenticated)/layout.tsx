import { TopNavbar } from '@/components/top-navbar';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNavbar />
      <main className="flex-1 bg-gray-50 px-6 py-8">{children}</main>
    </div>
  );
}

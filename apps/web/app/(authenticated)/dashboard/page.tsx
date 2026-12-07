'use client';

import Link from 'next/link';
import { useUser } from '@/hooks/use-auth';
import { useClinics } from '@/hooks/use-clinics';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardPage() {
  const { user, isLoading } = useUser();
  const { memberships, isLoading: clinicsLoading } = useClinics();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome, {user?.name || user?.email?.split('@')[0] || 'User'}!
        </h1>
        <p className="mt-1 text-sm text-gray-500">{user?.email}</p>
      </div>

      <Card className="border-gray-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-gray-900">
            Your clinics
          </CardTitle>
        </CardHeader>
        <CardContent>
          {clinicsLoading ? (
            <Skeleton className="h-16" />
          ) : memberships?.length ? (
            <ul className="divide-y divide-gray-100">
              {memberships.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between py-3"
                >
                  <div>
                    <span className="text-sm font-medium text-gray-900">
                      {m.clinic.name}
                    </span>
                    <p className="text-sm capitalize text-gray-500">
                      {m.roles.map((r) => r.toLowerCase()).join(', ')}
                    </p>
                  </div>
                  <div className="flex gap-4">
                    {m.roles.includes('PATIENT') && (
                      <Link
                        href={`/clinics/${m.clinic.id}`}
                        className="text-sm font-medium text-primary-base underline-offset-4 hover:underline"
                      >
                        My dashboard
                      </Link>
                    )}
                    {m.roles.includes('DOCTOR') && (
                      <Link
                        href={`/clinics/${m.clinic.id}/patients`}
                        className="text-sm font-medium text-primary-base underline-offset-4 hover:underline"
                      >
                        My patients
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">
              You are not a member of any clinic yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

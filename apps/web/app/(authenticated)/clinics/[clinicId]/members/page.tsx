'use client';

import { useParams } from 'next/navigation';
import { useClinics } from '@/hooks/use-clinics';
import { useMembers } from '@/hooks/use-members';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { InviteDialog } from '@/components/invite-dialog';
import { MemberList } from '@/components/member-list';
import { NoAccess } from '@/components/no-access';
import { PageHeader } from '@/components/page-header';
import { PendingInvitations } from '@/components/pending-invitations';

export default function MembersPage() {
  const { clinicId } = useParams<{ clinicId: string }>();
  const { memberships, isLoading: clinicsLoading } = useClinics();
  const membership = memberships?.find((m) => m.clinic.id === clinicId);
  const isAdmin = membership?.roles.includes('ADMIN') ?? false;
  // Ask the API only for admins: anyone else would get a 403
  const {
    members,
    total,
    hasMore,
    loadMore,
    refresh,
    isLoading,
    isValidating,
    error,
  } = useMembers(isAdmin ? clinicId : null);

  if (clinicsLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  if (!isAdmin) return <NoAccess />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Members"
        description={`${membership?.clinic.name} · everyone who belongs to this clinic`}
        action={
          <InviteDialog
            clinicId={clinicId}
            clinicName={membership?.clinic.name ?? 'your clinic'}
          />
        }
      />

      <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-semibold text-gray-900">
              Members{total !== undefined && ` (${total})`}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {isLoading ? (
            <Skeleton className="h-32" />
          ) : error ? (
            <p className="text-sm text-error">{error.message}</p>
          ) : (
            <>
              <MemberList
                clinicId={clinicId}
                members={members ?? []}
                ownId={membership?.id}
                refresh={refresh}
              />
              {total === 1 && (
                <p className="text-sm text-gray-600">
                  You are the only member so far. Invite your colleagues and
                  patients.
                </p>
              )}
              {hasMore && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={loadMore}
                  disabled={isValidating}
                >
                  Show more
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <PendingInvitations clinicId={clinicId} />
    </div>
  );
}

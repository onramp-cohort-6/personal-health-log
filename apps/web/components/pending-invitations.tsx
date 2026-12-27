'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { InvitationResponse } from '@repo/contracts';
import { useInvitations } from '@/hooks/use-invitations';
import { formatDayMonth } from '@/lib/format';
import { toastError } from '@/lib/toast-error';
import { RoleBadges } from '@/components/role-badges';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Who was invited but has not joined yet. Hidden while there is nobody. */
export function PendingInvitations({ clinicId }: { clinicId: string }) {
  const { invitations, error, resend, cancel } = useInvitations(clinicId);
  // Blocks a second click while an email is on its way
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (failure) {
      toastError(failure);
    } finally {
      setBusy(false);
    }
  };

  const history = (invitation: InvitationResponse) =>
    `Invited ${formatDayMonth(invitation.sentAt)} by ${invitation.invitedBy} · ` +
    `${invitation.expired ? 'expired' : 'expires'} ${formatDayMonth(invitation.expiresAt)}`;

  if (error) return <p className="text-sm text-error">{error.message}</p>;
  if (!invitations?.length) return null;

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold text-gray-900">
            Pending invitations ({invitations.length})
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-gray-300">
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <p className="font-semibold break-words text-gray-900">
                  {invitation.email}
                </p>
                <RoleBadges roles={invitation.roles} />
                <p className="text-sm text-gray-600">{history(invitation)}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="lg"
                  disabled={busy}
                  aria-label={`Send again to ${invitation.email}`}
                  onClick={() =>
                    run(
                      () => resend(invitation.id),
                      'Sent again. The earlier link no longer works.',
                    )
                  }
                >
                  Send again
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  disabled={busy}
                  aria-label={`Cancel the invitation of ${invitation.email}`}
                  onClick={() =>
                    run(() => cancel(invitation.id), 'Invitation cancelled')
                  }
                >
                  Cancel
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

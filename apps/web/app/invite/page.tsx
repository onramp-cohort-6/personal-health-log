'use client';

import { type ReactNode, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSWRConfig } from 'swr';
import {
  invitationRegisterRequestSchema,
  type InvitationPreviewResponse,
  type InvitationRegisterRequest,
  type MembershipResponse,
} from '@repo/contracts';
import { useAuth, useUser } from '@/hooks/use-auth';
import { useHashParam } from '@/hooks/use-hash-param';
import { useInvitation } from '@/hooks/use-invitation';
import { clinicHome } from '@/lib/active-clinic';
import { formatRoles } from '@/lib/format';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

/** The card every state of this page is shown in. */
function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <Card className="w-full max-w-md rounded-2xl border-gray-300 bg-white">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl">{title}</h1>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** For someone without an account: a name is all that is missing. */
function CreateAccount({
  token,
  onJoined,
}: {
  token: string;
  onJoined: (membership: MembershipResponse) => void;
}) {
  const { registerWithInvitation } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<InvitationRegisterRequest>({
    resolver: zodResolver(invitationRegisterRequestSchema),
    defaultValues: { token, name: '' },
  });

  const onSubmit = async (data: InvitationRegisterRequest) => {
    try {
      const { membership } = await registerWithInvitation(data);
      onJoined(membership);
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Your name</Label>
        <Input
          id="name"
          className="h-11"
          autoComplete="name"
          aria-invalid={!!errors.name}
          {...register('name')}
        />
        {errors.name && (
          <p className="text-sm text-error">{errors.name.message}</p>
        )}
      </div>
      <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
        Create account and join
      </Button>
    </form>
  );
}

/** For the invited person when they are signed in already. */
function Accept({
  accept,
  onJoined,
}: {
  accept: () => Promise<MembershipResponse>;
  onJoined: (membership: MembershipResponse) => void;
}) {
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    try {
      onJoined(await accept());
    } catch (error) {
      toastError(error);
      setBusy(false);
    }
  };
  return (
    <Button className="h-11 w-full" onClick={join} disabled={busy}>
      Accept invitation
    </Button>
  );
}

/**
 * For someone who has an account but is not signed in to it. The invitation
 * alone must not open an account, so they get a sign-in link that leads back.
 */
function SignInFirst({ token, email }: { token: string; email: string }) {
  const { requestMagicLink } = useAuth();
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');

  const send = async () => {
    setState('busy');
    try {
      await requestMagicLink({ email, invitationToken: token });
      setState('sent');
    } catch (error) {
      toastError(error);
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <p className="text-sm text-gray-700">
        Check your inbox. The link brings you back here to accept.
      </p>
    );
  }
  return (
    <>
      <p className="text-sm text-gray-700">
        You already have an account. Sign in to accept.
      </p>
      <Button
        className="h-11 w-full"
        onClick={send}
        disabled={state === 'busy'}
      >
        Email me a sign-in link
      </Button>
    </>
  );
}

function Invitation({
  token,
  invitation,
  accept,
}: {
  token: string;
  invitation: InvitationPreviewResponse;
  accept: () => Promise<MembershipResponse>;
}) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { user, isLoading } = useUser({ redirectOnUnauthenticated: false });
  const { clinicName, email, roles, hasAccount } = invitation;

  const onJoined = async (membership: MembershipResponse) => {
    // The clinic pages check this list, so it must have the new clinic
    await mutate('/clinics');
    router.replace(clinicHome(membership));
  };

  if (isLoading) return <Skeleton className="h-56 w-full max-w-md" />;

  return (
    <Panel
      title={`Join ${clinicName}`}
      description={`${email} is invited as: ${formatRoles(roles)}`}
    >
      {user && user.email !== email && (
        <p className="text-sm text-gray-700">
          You are signed in as {user.email}. Going on signs you out of that
          account.
        </p>
      )}
      {user?.email === email ? (
        <Accept accept={accept} onJoined={onJoined} />
      ) : hasAccount ? (
        <SignInFirst token={token} email={email} />
      ) : (
        <CreateAccount token={token} onJoined={onJoined} />
      )}
    </Panel>
  );
}

function InviteContent() {
  const token = useHashParam('token');
  const { invitation, error, retry, accept } = useInvitation(token ?? null);

  // Only these two are about the link. Anything else may work in a moment
  if (error && error.status !== 400 && error.status !== 404) {
    return (
      <Panel
        title="Something went wrong"
        description="We could not load your invitation. Your link may still work."
      >
        <Button className="h-11 w-full" onClick={retry}>
          Try again
        </Button>
      </Panel>
    );
  }

  if (token === null || error) {
    return (
      <Panel
        title="This invitation can't be opened"
        description={error?.message ?? 'The link is incomplete.'}
      >
        <p className="text-sm text-gray-700">
          Ask your clinic to send it again. If you have joined already,{' '}
          <a href="/dashboard" className="text-primary-base underline">
            open your clinic
          </a>
          .
        </p>
      </Panel>
    );
  }
  // Loading, or just joined: signing in empties the cache before the page leaves
  if (!token || !invitation)
    return <Skeleton className="h-56 w-full max-w-md" />;
  return <Invitation token={token} invitation={invitation} accept={accept} />;
}

export default function InvitePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 p-6">
      <InviteContent />
    </main>
  );
}

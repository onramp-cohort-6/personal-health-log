'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { Annoyed, Frown, Laugh, Meh, Smile } from 'lucide-react';
import { useUser } from '@/hooks/use-auth';
import { useClinics } from '@/hooks/use-clinics';
import { useEntries } from '@/hooks/use-entries';
import { formatDayDateTime, greeting } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { NoAccess } from '@/components/no-access';

const MOODS: { score: number; label: string; icon: LucideIcon }[] = [
  { score: 1, label: 'Rough', icon: Frown },
  { score: 2, label: 'Low', icon: Annoyed },
  { score: 3, label: 'Okay', icon: Meh },
  { score: 4, label: 'Good', icon: Smile },
  { score: 5, label: 'Great', icon: Laugh },
];

const STATS = ['Average mood', 'Average sleep', 'Medication taken'];

const cardClass = 'rounded-2xl border-gray-300 bg-white shadow-sm';

/** Body of a section whose data the app does not record yet */
function ComingSoon({ what }: { what: string }) {
  return (
    <p className="text-sm text-gray-600">
      {what} will appear here once the app records it.
    </p>
  );
}

export default function ClinicDashboardPage() {
  const { clinicId } = useParams<{ clinicId: string }>();
  const { user } = useUser();
  const { memberships, isLoading: clinicsLoading } = useClinics();
  const membership = memberships?.find((m) => m.clinic.id === clinicId);
  const isPatient = membership?.roles.includes('PATIENT') ?? false;
  // Ask the API only for patients: anyone else would get a 403
  const { entries, isLoading, error } = useEntries(isPatient ? clinicId : null);

  if (clinicsLoading || !user) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    );
  }

  // Not a member of this clinic at all
  if (!membership) return <NoAccess />;

  if (!isPatient) {
    return (
      <div className="mx-auto max-w-5xl space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">
          {membership?.clinic.name ?? 'Clinic'}
        </h1>
        <p className="text-sm text-gray-600">
          This dashboard is for patients of this clinic.{' '}
          {membership?.roles.includes('DOCTOR') && (
            <Link
              href={`/clinics/${clinicId}/patients`}
              className="font-medium text-primary-base underline-offset-4 hover:underline"
            >
              See your patients
            </Link>
          )}{' '}
          {membership?.roles.includes('ADMIN') && (
            <Link
              href={`/clinics/${clinicId}/members`}
              className="font-medium text-primary-base underline-offset-4 hover:underline"
            >
              See the members
            </Link>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Greeting and mood check-in */}
      <section className="rounded-2xl bg-primary-100 p-7">
        <h1 className="text-3xl font-bold text-gray-900">
          {greeting()}, {user.name}
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          How are you feeling today? Mood check-ins are coming soon.
        </p>
        <div className="mt-4 grid grid-cols-5 gap-3">
          {MOODS.map(({ score, label, icon: Icon }) => (
            <button
              key={score}
              type="button"
              disabled
              className="flex flex-col items-center gap-2 rounded-xl border-2 border-gray-400 bg-white py-4 text-sm font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon className="h-8 w-8" strokeWidth={1.5} />
              {score} · {label}
            </button>
          ))}
        </div>
      </section>

      {/* Summary figures */}
      <div className="grid gap-5 md:grid-cols-3">
        {STATS.map((label) => (
          <Card key={label} className={cn(cardClass, 'gap-1 py-5')}>
            <CardContent className="px-5">
              <p className="text-xs text-gray-600">{label}</p>
              <p className="mt-1 text-3xl font-semibold text-gray-400">—</p>
              <p className="text-xs text-gray-500">Not tracked yet</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Mood and sleep chart */}
      <Card className={cardClass}>
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-gray-900">
            Mood and sleep
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-gray-400">
            <ComingSoon what="Your mood and sleep over the last 30 days" />
          </div>
        </CardContent>
      </Card>

      {/* Symptoms and medications */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card className={cardClass}>
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-900">
              Most frequent symptoms
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ComingSoon what="Your most frequent symptoms" />
          </CardContent>
        </Card>
        <Card className={cardClass}>
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-900">
              Medications today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ComingSoon what="Today's medications" />
          </CardContent>
        </Card>
      </div>

      {/* Diary entries: the one section backed by real data */}
      <Card className={cardClass}>
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-gray-900">
            Your entries at {membership?.clinic.name}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : error ? (
            <p className="text-sm text-error">{error.message}</p>
          ) : !entries?.length ? (
            <p className="text-sm text-gray-600">
              You have no entries at this clinic yet.
            </p>
          ) : (
            <ul className="divide-y divide-gray-300">
              {entries.map((entry) => (
                <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-xs text-gray-600">
                    {formatDayDateTime(entry.occurredAt)}
                  </p>
                  {entry.note && (
                    <p className="mt-1 text-sm text-gray-900">{entry.note}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Next visit */}
      <section className="flex flex-col gap-4 rounded-2xl bg-primary-100 p-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Prepare for your next visit
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Visits and reports are coming soon. You will build a summary to
            bring, and choose what to include and who can see it.
          </p>
        </div>
        <Button
          variant="outline"
          disabled
          className="rounded-full border-2 border-primary-base px-5 text-primary-base"
        >
          Create report
        </Button>
      </section>
    </div>
  );
}

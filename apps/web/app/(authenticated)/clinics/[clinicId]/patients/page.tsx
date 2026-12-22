'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import type { PatientResponse } from '@repo/contracts';
import { useClinics } from '@/hooks/use-clinics';
import { usePatients } from '@/hooks/use-patients';
import { formatDayMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { NoAccess } from '@/components/no-access';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function SharingBadge({ patient }: { patient: PatientResponse }) {
  const label = !patient.sharesEntries
    ? 'Not sharing'
    : patient.latestSharedEntryAt
      ? 'Sharing'
      : 'No entries';
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
        patient.sharesEntries
          ? 'bg-primary-100 text-primary-base'
          : 'bg-secondary-200 text-gray-700',
      )}
    >
      {label}
    </span>
  );
}

export default function PatientsPage() {
  const { clinicId } = useParams<{ clinicId: string }>();
  const { memberships, isLoading: clinicsLoading } = useClinics();
  const membership = memberships?.find((m) => m.clinic.id === clinicId);
  const isDoctor = membership?.roles.includes('DOCTOR') ?? false;
  // Ask the API only for doctors: anyone else would get a 403
  const { patients, isLoading, error } = usePatients(
    isDoctor ? clinicId : null,
  );
  const [search, setSearch] = useState('');

  const clinicName = membership?.clinic.name;

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? patients?.filter((p) => p.name.toLowerCase().includes(term))
      : patients;
  }, [patients, search]);

  if (clinicsLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  if (!isDoctor) return <NoAccess />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">My patients</h1>
        <p className="mt-1 text-sm text-gray-600">
          {clinicName ?? 'Clinic'} · you see only what each patient has shared
        </p>
      </div>

      <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
        <CardContent className="space-y-6">
          <div className="max-w-sm space-y-2">
            <Label htmlFor="patient-search" className="text-gray-700">
              Search patients
            </Label>
            <Input
              id="patient-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11"
            />
          </div>

          {isLoading ? (
            <Skeleton className="h-32" />
          ) : error ? (
            <p className="text-sm text-error">{error.message}</p>
          ) : !patients?.length ? (
            <p className="text-sm text-gray-600">
              No patients are assigned to you at this clinic.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-gray-300 hover:bg-transparent">
                  <TableHead className="text-xs font-normal text-gray-600">
                    Patient
                  </TableHead>
                  <TableHead className="text-xs font-normal text-gray-600">
                    Assigned
                  </TableHead>
                  <TableHead className="text-xs font-normal text-gray-600">
                    Latest shared entry
                  </TableHead>
                  <TableHead className="text-xs font-normal text-gray-600">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown?.map((patient) => (
                  <TableRow key={patient.id} className="border-gray-300">
                    <TableCell className="py-3.5 font-semibold text-gray-900">
                      {patient.name}
                    </TableCell>
                    <TableCell className="text-gray-700">
                      Assigned {formatDayMonth(patient.assignedAt)}
                    </TableCell>
                    <TableCell className="text-gray-700">
                      {patient.latestSharedEntryAt
                        ? formatDayMonth(patient.latestSharedEntryAt)
                        : 'Nothing shared yet'}
                    </TableCell>
                    <TableCell>
                      <SharingBadge patient={patient} />
                    </TableCell>
                  </TableRow>
                ))}
                {shown?.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={4} className="text-gray-600">
                      No patients match “{search}”.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

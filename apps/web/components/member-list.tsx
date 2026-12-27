import type { MemberResponse } from '@repo/contracts';
import { formatDayMonth, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AssignDialog } from '@/components/assign-dialog';
import { RoleBadges } from '@/components/role-badges';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const columns = 'md:grid md:grid-cols-[2.2fr_0.7fr_1.3fr_2fr] md:gap-4';

/** What an admin wants to know about someone, next to their role. */
function details({ roles, doctors, patientCount }: MemberResponse): string {
  if (roles.includes('PATIENT')) {
    if (!doctors.length) return 'No doctor yet';
    return `${doctors.length === 1 ? 'Doctor' : 'Doctors'}: ${doctors.join(', ')}`;
  }
  if (roles.includes('DOCTOR')) {
    if (!patientCount) return 'No patients yet';
    return `${patientCount} ${patientCount === 1 ? 'patient' : 'patients'}`;
  }
  return 'Manages this clinic';
}

interface Props {
  clinicId: string;
  members: MemberResponse[];
  /** The reader's own membership, marked "(you)" */
  ownId?: string;
  /** Loads the list again after a change */
  refresh: () => Promise<unknown>;
}

/** The members in columns, or one under the other on a phone. */
export function MemberList({ clinicId, members, ownId, refresh }: Props) {
  return (
    <div>
      {/* Says what the columns are; on a phone each value speaks for itself */}
      <div
        aria-hidden
        className={cn('hidden pb-3 text-xs text-gray-600', columns)}
      >
        <span>Name</span>
        <span>Joined</span>
        <span>Role</span>
        <span>Details</span>
      </div>
      <ul
        aria-label="Members"
        className="divide-y divide-gray-300 md:border-t md:border-gray-300"
      >
        {members.map((member) => (
          <li
            key={member.id}
            className={cn(
              'grid grid-cols-[minmax(0,1fr)_fit-content(7rem)] items-center gap-x-3 gap-y-2 py-4',
              columns,
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-10">
                <AvatarFallback className="bg-primary-100 text-sm font-semibold text-gray-900">
                  {initials(member.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">
                  {member.name}
                  {member.id === ownId && (
                    <span className="font-normal text-gray-600"> (you)</span>
                  )}
                </p>
                <p className="truncate text-sm text-gray-600">{member.email}</p>
              </div>
            </div>
            {/* On a phone the date and the details go below the roles */}
            <p className="order-1 col-span-2 text-sm text-gray-700 md:order-none md:col-span-1">
              <span className="md:sr-only">Joined </span>
              {formatDayMonth(member.joinedAt)}
            </p>
            <RoleBadges roles={member.roles} />
            <div className="order-1 col-span-2 flex items-center justify-between gap-3 md:order-none md:col-span-1">
              <p className="text-sm text-gray-700">{details(member)}</p>
              {(member.roles.includes('PATIENT') ||
                member.roles.includes('DOCTOR')) && (
                <AssignDialog
                  clinicId={clinicId}
                  member={member}
                  onSaved={refresh}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

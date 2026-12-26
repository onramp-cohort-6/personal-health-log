import type { MemberResponse } from '@repo/contracts';
import { formatDayMonth, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RoleBadges } from '@/components/role-badges';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const columns = 'md:grid md:grid-cols-[2.2fr_1.4fr_0.7fr] md:gap-4';

interface Props {
  members: MemberResponse[];
  /** The reader's own membership, marked "(you)" */
  ownId?: string;
}

/** The members in columns, or one under the other on a phone. */
export function MemberList({ members, ownId }: Props) {
  return (
    <div>
      {/* Says what the columns are; on a phone each value speaks for itself */}
      <div
        aria-hidden
        className={cn('hidden pb-3 text-xs text-gray-600', columns)}
      >
        <span>Name</span>
        <span>Role</span>
        <span>Joined</span>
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
            <RoleBadges roles={member.roles} />
            <p className="col-span-2 text-sm text-gray-700 md:col-span-1">
              <span className="md:sr-only">Joined </span>
              {formatDayMonth(member.joinedAt)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

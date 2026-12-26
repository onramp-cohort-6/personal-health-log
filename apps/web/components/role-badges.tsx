import type { Role } from '@repo/contracts';
import { ROLE_LABELS } from '@/lib/format';
import { cn } from '@/lib/utils';

const ROLE_COLORS: Record<Role, string> = {
  ADMIN: 'bg-primary-200',
  DOCTOR: 'bg-blue/15',
  PATIENT: 'bg-secondary-200',
};

/** One badge per role, each role in its own colour. */
export function RoleBadges({ roles }: { roles: Role[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {roles.map((role) => (
        <span
          key={role}
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium text-gray-700',
            ROLE_COLORS[role],
          )}
        >
          {ROLE_LABELS[role]}
        </span>
      ))}
    </span>
  );
}

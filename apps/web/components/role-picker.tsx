import type { Role } from '@repo/contracts';

/** Every set of roles one person may have, so no other can be chosen. */
const CHOICES: { roles: Role[]; title: string; description: string }[] = [
  {
    roles: ['PATIENT'],
    title: 'Patient',
    description: 'Keeps a diary and shares reports with doctors.',
  },
  {
    roles: ['DOCTOR'],
    title: 'Doctor',
    description: 'Sees the reports patients share with them.',
  },
  {
    roles: ['ADMIN'],
    title: 'Clinic admin',
    description: 'Manages members. Never sees health information.',
  },
  {
    roles: ['DOCTOR', 'ADMIN'],
    title: 'Doctor and clinic admin',
    description: 'A doctor who also manages members.',
  },
];

interface Props {
  value: Role[];
  onChange: (roles: Role[]) => void;
}

const sameSet = (a: Role[], b: Role[]) =>
  a.length === b.length && a.every((role) => b.includes(role));

/** One card per role. Radio buttons, so the arrow keys move between them. */
export function RolePicker({ value, onChange }: Props) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-gray-900">Role</legend>
      <div className="space-y-2">
        {CHOICES.map(({ roles, title, description }) => (
          <label
            key={title}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-400 p-3 has-checked:border-primary-base has-checked:bg-primary-100 has-focus-visible:ring-2 has-focus-visible:ring-primary-base"
          >
            <input
              type="radio"
              name="role"
              className="mt-0.5 size-4 shrink-0 accent-primary-base outline-none"
              aria-label={title}
              aria-description={description}
              checked={sameSet(roles, value)}
              onChange={() => onChange(roles)}
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900">
                {title}
              </span>
              <span className="block text-sm text-gray-700">{description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

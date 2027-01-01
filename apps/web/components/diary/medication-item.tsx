import type {
  MedicationListResponse,
  MedicationResponse,
} from '@repo/contracts';
import { formatShortDay } from '@/lib/format';
import type { MedicationAction } from '@/components/diary/medication-actions';
import { MedicationMenu } from '@/components/diary/medication-menu';
import { medicationLabel } from '@/components/diary/dose-row';

interface Props {
  today: string;
  medication: MedicationListResponse['medications'][number];
  /** The doses of today are not known yet */
  waiting: boolean;
  onAction: (action: MedicationAction) => void;
}

export const scheduleOf = ({ times }: MedicationResponse) =>
  times.length > 0 ? `Every day at ${times.join(', ')}` : 'When needed';

/** One medication: its schedule, since when, and the doses before it. */
export function MedicationItem({
  today,
  medication: { versions, canDelete },
  waiting,
  onAction,
}: Props) {
  const [newest, ...earlier] = versions;
  const oldest = versions.at(-1);
  if (!newest || !oldest) return null;
  const day = (date: string) => formatShortDay(date, today);

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1 text-sm break-words text-gray-600">
          <p className="font-medium text-gray-900">
            {medicationLabel(newest.name, newest.dose)}
          </p>
          <p>{scheduleOf(newest)}</p>
          {newest.instructions && <p>{newest.instructions}</p>}
          {newest.reason && <p>For {newest.reason}</p>}
          <p>
            {newest.endedOn
              ? `${day(oldest.startedOn)} to ${day(newest.endedOn)}`
              : `Since ${day(oldest.startedOn)}`}
          </p>
        </div>
        <MedicationMenu
          row={{
            medicationId: newest.id,
            name: newest.name,
            dose: newest.dose,
            current: newest.endedOn ? null : newest,
            canDelete,
          }}
          date={today}
          today={today}
          waiting={waiting}
          onAction={onAction}
        />
      </div>
      {earlier.length > 0 && (
        <details className="text-sm break-words text-gray-600">
          <summary className="cursor-pointer py-1 font-medium">
            Earlier doses ({earlier.length})
          </summary>
          <ul className="space-y-1">
            {earlier.map((version) => (
              <li key={version.id}>
                {version.dose && `${version.dose} · `}
                {scheduleOf(version)}, {day(version.startedOn)} to{' '}
                {day(version.endedOn!)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

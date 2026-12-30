import type { EntryResponse } from '@repo/contracts';
import { formatEntryTime } from '@/lib/format';
import { MOODS } from '@/lib/moods';
import { Badge } from '@/components/ui/badge';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';

interface Props {
  entries: EntryResponse[];
}

/** The day's entries, newest first. */
export function EntryList({ entries }: Props) {
  if (entries.length === 0) {
    return (
      <Empty className="border border-gray-300 bg-white">
        <EmptyHeader>
          <EmptyTitle>No entries on this day</EmptyTitle>
          <EmptyDescription>
            Add a mood, a note or a symptom above.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ul className="divide-y divide-gray-300 rounded-2xl border border-gray-300 bg-white">
      {entries.map((entry) => {
        const mood = MOODS.find((item) => item.score === entry.mood);
        return (
          <li key={entry.id} className="space-y-2 px-4 py-3">
            <p className="text-xs text-gray-600">
              {formatEntryTime(
                entry.occurredAt,
                entry.localDate,
                entry.timeZone,
              )}
            </p>
            {mood && (
              <p className="text-sm font-medium text-gray-900">{mood.label}</p>
            )}
            {entry.note && (
              <p className="text-sm text-gray-900">{entry.note}</p>
            )}
            {entry.symptoms.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {entry.symptoms.map((symptom) => (
                  <Badge key={symptom.symptomId} variant="secondary">
                    {symptom.name} {symptom.severity}/5
                  </Badge>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

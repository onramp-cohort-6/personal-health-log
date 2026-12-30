import type { EntryResponse } from '@repo/contracts';
import { formatEntryTime } from '@/lib/format';
import { MOODS } from '@/lib/moods';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';

interface Props {
  entries: EntryResponse[];
  heading?: string;
  emptyDescription?: string;
  highlightedId?: string | null;
  onEdit: (entry: EntryResponse) => void;
  onDelete: (entry: EntryResponse) => void;
}

/** The day's entries, newest first. */
export function EntryList({
  entries,
  heading,
  emptyDescription = 'Add a mood, a note or a symptom above.',
  highlightedId,
  onEdit,
  onDelete,
}: Props) {
  if (entries.length === 0) {
    return (
      <div className="space-y-2">
        {heading && (
          <h3 className="text-base font-semibold text-gray-900">{heading}</h3>
        )}
        <Empty className="border border-gray-300 bg-white">
          <EmptyHeader>
            <EmptyTitle>No entries on this day</EmptyTitle>
            <EmptyDescription>{emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {heading && (
        <h3 className="text-base font-semibold text-gray-900">{heading}</h3>
      )}
      <ul className="divide-y divide-gray-300 rounded-2xl border border-gray-300 bg-white">
        {entries.map((entry) => {
          const mood = MOODS.find((item) => item.score === entry.mood);
          const time = formatEntryTime(
            entry.occurredAt,
            entry.localDate,
            entry.timeZone,
          );
          return (
            <li
              key={entry.id}
              id={`entry-${entry.id}`}
              className={
                entry.id === highlightedId
                  ? 'space-y-2 bg-primary-100 px-4 py-3'
                  : 'space-y-2 px-4 py-3'
              }
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs text-gray-600">{time}</p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit entry at ${time}`}
                    onClick={() => onEdit(entry)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete entry at ${time}`}
                    onClick={() => onDelete(entry)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
              {mood && (
                <p className="text-sm font-medium text-gray-900">
                  {mood.label}
                </p>
              )}
              {entry.note && (
                <p className="text-sm break-words whitespace-pre-wrap text-gray-900">
                  {entry.note}
                </p>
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
    </div>
  );
}

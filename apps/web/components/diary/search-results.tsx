import type { EntryResponse } from '@repo/contracts';
import { formatDiaryDay, formatEntryTime } from '@/lib/format';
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
  today: string;
  entries: EntryResponse[];
  hasMore: boolean;
  loadingMore: boolean;
  onOpen: (entry: EntryResponse) => void;
  onMore: () => void;
}

function groupByDay(entries: EntryResponse[]) {
  const groups: { date: string; entries: EntryResponse[] }[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.date === entry.localDate) last.entries.push(entry);
    else groups.push({ date: entry.localDate, entries: [entry] });
  }
  return groups;
}

/** Matching entries, grouped by day, newest first. */
export function SearchResults({
  today,
  entries,
  hasMore,
  loadingMore,
  onOpen,
  onMore,
}: Props) {
  if (entries.length === 0) {
    return (
      <Empty className="border border-gray-300 bg-white">
        <EmptyHeader>
          <EmptyTitle>No matching entries</EmptyTitle>
          <EmptyDescription>
            Try another word, a symptom or a mood.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      {groupByDay(entries).map((group) => (
        <section key={group.date} className="space-y-2">
          <h2 className="text-base font-semibold text-gray-900">
            {formatDiaryDay(group.date, today)}
          </h2>
          <ul className="divide-y divide-gray-300 rounded-2xl border border-gray-300 bg-white">
            {group.entries.map((entry) => {
              const mood = MOODS.find((item) => item.score === entry.mood);
              const time = formatEntryTime(
                entry.occurredAt,
                entry.localDate,
                entry.timeZone,
              );
              return (
                <li key={entry.id} className="space-y-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-gray-600">{time}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Go to entry at ${time}`}
                      onClick={() => onOpen(entry)}
                    >
                      Go to entry
                    </Button>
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
        </section>
      ))}
      {hasMore && (
        <Button
          type="button"
          variant="outline"
          disabled={loadingMore}
          onClick={onMore}
        >
          More results
        </Button>
      )}
    </div>
  );
}

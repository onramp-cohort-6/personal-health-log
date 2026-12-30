'use client';

import type { SleepResponse } from '@repo/contracts';
import { localFromMoment } from '@repo/time';
import { formatSleepLength, formatSleepSpan } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Props {
  periods: SleepResponse[];
  onAdd: () => void;
  onEdit: (period: SleepResponse) => void;
  onDelete: (period: SleepResponse) => void;
}

function spanOf(period: SleepResponse) {
  const bed = localFromMoment(new Date(period.bedAt), period.timeZone);
  const woke = localFromMoment(new Date(period.wokeAt), period.timeZone);
  const minutes = Math.round(
    (new Date(period.wokeAt).getTime() - new Date(period.bedAt).getTime()) /
      60_000,
  );
  return {
    minutes,
    label: formatSleepSpan(bed.date, bed.time, woke.date, woke.time, minutes),
  };
}

/** The day's sleep: each period, the total, and Add sleep. */
export function SleepCard({ periods, onAdd, onEdit, onDelete }: Props) {
  const rows = periods.map((period) => ({ period, ...spanOf(period) }));
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg font-semibold text-gray-900">
          Sleep
        </CardTitle>
        <Button type="button" onClick={onAdd}>
          Add sleep
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-gray-900">
          {total === 0
            ? 'No sleep recorded'
            : `Slept ${formatSleepLength(total)}`}
        </p>
        {rows.length > 0 && (
          <ul className="divide-y divide-gray-300 rounded-xl border border-gray-300">
            {rows.map(({ period, label }) => (
              <li
                key={period.id}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <p className="text-sm text-gray-900">{label}</p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit sleep ${label}`}
                    onClick={() => onEdit(period)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete sleep ${label}`}
                    onClick={() => onDelete(period)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

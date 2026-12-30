'use client';

import type { DueDose } from '@repo/contracts';
import { previousDay } from '@repo/time';
import { useDiaryDay } from '@/hooks/use-diary-day';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  clinicId: string;
  date: string;
  row: DueDose | null;
  onOpenChange: (open: boolean) => void;
  onTonight: () => void;
  onLastNight: (row: DueDose) => void;
}

function lastNightRow(
  due: DueDose[] | undefined,
  row: DueDose,
): DueDose | undefined {
  return due?.find(
    (item) =>
      item.current?.id === row.current?.id &&
      item.scheduledTime === row.scheduledTime &&
      item.record === null,
  );
}

/** Asks whether a dose ticked more than 4 hours early was last night's. */
export function EarlyDoseDialog({
  clinicId,
  date,
  row,
  onOpenChange,
  onTonight,
  onLastNight,
}: Props) {
  const yesterday = previousDay(date);
  const { day, isLoading } = useDiaryDay(
    row ? clinicId : null,
    row ? yesterday : null,
  );
  const lastNight = row ? lastNightRow(day?.due, row) : undefined;

  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            This dose is due tonight at {row?.scheduledTime}.
          </DialogTitle>
          <DialogDescription>
            A dose more than 4 hours early may be last night&apos;s.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {isLoading ? (
            <p className="text-sm text-gray-600">Loading yesterday…</p>
          ) : (
            lastNight && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onLastNight(lastNight)}
              >
                It was last night&apos;s
              </Button>
            )
          )}
          <Button type="button" onClick={onTonight}>
            I took tonight&apos;s early
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

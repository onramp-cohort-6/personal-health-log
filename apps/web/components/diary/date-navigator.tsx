'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EARLIEST_DATE } from '@repo/contracts';
import { nextDay, previousDay } from '@repo/time';
import { formatDiaryDay } from '@/lib/format';
import { Button, buttonVariants } from '@/components/ui/button';

interface Props {
  clinicId: string;
  date: string;
  today: string;
}

function dayHref(clinicId: string, date: string, today: string) {
  const base = `/clinics/${clinicId}/diary`;
  return date === today ? base : `${base}?date=${date}`;
}

/** Previous day, next day, and back to today. Closed at both ends of the diary. */
export function DateNavigator({ clinicId, date, today }: Props) {
  const previous = previousDay(date);
  const next = nextDay(date);
  const onToday = date === today;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {date <= EARLIEST_DATE ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled
          aria-label="Previous day"
        >
          <ChevronLeft />
        </Button>
      ) : (
        <Link
          href={dayHref(clinicId, previous, today)}
          aria-label="Previous day"
          className={buttonVariants({ variant: 'outline', size: 'icon' })}
        >
          <ChevronLeft />
        </Link>
      )}
      <p className="min-w-40 text-center text-lg font-semibold text-gray-900">
        {formatDiaryDay(date, today)}
      </p>
      {onToday ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled
          aria-label="Next day"
        >
          <ChevronRight />
        </Button>
      ) : (
        <Link
          href={dayHref(clinicId, next, today)}
          aria-label="Next day"
          className={buttonVariants({ variant: 'outline', size: 'icon' })}
        >
          <ChevronRight />
        </Link>
      )}
      {!onToday && (
        <Link
          href={dayHref(clinicId, today, today)}
          className={buttonVariants({ variant: 'ghost' })}
        >
          Back to today
        </Link>
      )}
    </div>
  );
}

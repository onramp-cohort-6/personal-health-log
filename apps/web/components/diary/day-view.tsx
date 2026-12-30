'use client';

import type { DiaryDayResponse } from '@repo/contracts';
import { DateNavigator } from '@/components/diary/date-navigator';
import { EntryList } from '@/components/diary/entry-list';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  day: DiaryDayResponse;
}

/** The day's cards, in the order of the design. Adding, sleep and medications come later. */
export function DayView({ clinicId, date, today, day }: Props) {
  return (
    <div className="space-y-5">
      <DateNavigator clinicId={clinicId} date={date} today={today} />
      <EntryList entries={day.entries} />
    </div>
  );
}

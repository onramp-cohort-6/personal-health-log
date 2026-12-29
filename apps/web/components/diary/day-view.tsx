'use client';

import type { DiaryDayResponse, SymptomResponse } from '@repo/contracts';
import { DateNavigator } from '@/components/diary/date-navigator';
import { EntryForm } from '@/components/diary/entry-form';
import { EntryList } from '@/components/diary/entry-list';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  day: DiaryDayResponse;
  symptoms: SymptomResponse[];
  reloadDay: () => Promise<unknown>;
  onSaved: (savedDate: string) => void;
}

/** The day's cards, in the order of the design. Sleep and medications come later. */
export function DayView({
  clinicId,
  date,
  today,
  day,
  symptoms,
  reloadDay,
  onSaved,
}: Props) {
  return (
    <div className="space-y-5">
      <DateNavigator clinicId={clinicId} date={date} today={today} />
      <EntryForm
        clinicId={clinicId}
        date={date}
        today={today}
        symptoms={symptoms}
        onSaved={onSaved}
        reloadDay={reloadDay}
      />
      <EntryList entries={day.entries} />
    </div>
  );
}

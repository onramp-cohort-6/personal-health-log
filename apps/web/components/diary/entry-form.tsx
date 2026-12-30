'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  entryCreateRequestSchema,
  type SymptomResponse,
} from '@repo/contracts';
import { diaryToday, localFromMoment } from '@repo/time';
import { createEntry } from '@/hooks/use-entries';
import { browserTimeZone } from '@/hooks/use-today';
import { toast } from 'sonner';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  EntryFields,
  hasEntryContent,
  type EntryFieldValues,
} from '@/components/diary/entry-fields';

interface Props {
  clinicId: string;
  date: string;
  today: string;
  symptoms: SymptomResponse[];
  onSaved: (savedDate: string) => void;
  reloadDay: () => Promise<unknown>;
}

const empty = (): EntryFieldValues => ({
  mood: null,
  note: '',
  time: '',
  symptoms: [],
});

/** Adding an entry. On today, an empty time means the moment of saving. */
export function EntryForm({
  clinicId,
  date,
  today,
  symptoms,
  onSaved,
  reloadDay,
}: Props) {
  const router = useRouter();
  const [values, setValues] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [timeError, setTimeError] = useState<string | null>(null);
  const onToday = date === today;

  const submit = async () => {
    if (!hasEntryContent(values) || saving) return;
    const timeZone = browserTimeZone();
    const now = new Date();
    const useNow = onToday && values.time === '';
    if (!useNow && values.time === '') {
      setTimeError('Enter a time');
      return;
    }
    setTimeError(null);

    const localDate = useNow ? diaryToday(timeZone, now) : date;
    const time = useNow ? localFromMoment(now, timeZone).time : values.time;
    const parsed = entryCreateRequestSchema.safeParse({
      localDate,
      timeZone,
      time,
      mood: values.mood,
      note: values.note.trim() ? values.note : null,
      symptoms: values.symptoms.map((symptom) =>
        symptom.symptomId
          ? { symptomId: symptom.symptomId, severity: symptom.severity }
          : { name: symptom.name, severity: symptom.severity },
      ),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Check the entry');
      return;
    }

    setSaving(true);
    try {
      await createEntry(clinicId, parsed.data, reloadDay);
      setValues(empty());
      onSaved(localDate);
      if (localDate !== date) {
        const base = `/clinics/${clinicId}/diary`;
        router.push(
          localDate === diaryToday(timeZone)
            ? base
            : `${base}?date=${localDate}`,
        );
      }
    } catch (error) {
      toastError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-gray-900">
          Add an entry
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <EntryFields
          values={values}
          onChange={setValues}
          symptoms={symptoms}
          timeOptional={onToday}
        />
        {timeError && <p className="text-sm text-error">{timeError}</p>}
        <Button
          type="button"
          onClick={submit}
          disabled={!hasEntryContent(values) || saving}
        >
          Save entry
        </Button>
      </CardContent>
    </Card>
  );
}

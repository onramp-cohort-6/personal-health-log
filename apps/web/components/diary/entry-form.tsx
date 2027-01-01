'use client';

import { useForm, useWatch } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import {
  entryCreateRequestSchema,
  type EntryCreateRequest,
  type SymptomResponse,
} from '@repo/contracts';
import { diaryToday, localFromMoment } from '@repo/time';
import { createEntry } from '@/hooks/use-entries';
import { browserTimeZone } from '@/hooks/use-today';
import { firstError, requestResolver } from '@/lib/request-form';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  EntryFields,
  entryRequestFields,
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
  const onToday = date === today;
  const form = useForm<EntryFieldValues, unknown, EntryCreateRequest>({
    defaultValues: empty(),
    resolver: requestResolver(entryCreateRequestSchema, (values) => {
      const timeZone = browserTimeZone();
      const now = new Date();
      const useNow = onToday && values.time === '';
      return {
        ...entryRequestFields(values),
        localDate: useNow ? diaryToday(timeZone, now) : date,
        timeZone,
        time: useNow ? localFromMoment(now, timeZone).time : values.time,
      };
    }),
  });
  const filled = useWatch({ control: form.control, compute: hasEntryContent });
  const { errors, isSubmitting: saving } = form.formState;
  const problem = firstError(errors);

  const submit = form.handleSubmit(async (body) => {
    try {
      await createEntry(clinicId, body, reloadDay);
      form.reset(empty());
      onSaved(body.localDate);
      if (body.localDate !== date) {
        const base = `/clinics/${clinicId}/diary`;
        router.push(
          body.localDate === diaryToday(body.timeZone)
            ? base
            : `${base}?date=${body.localDate}`,
        );
      }
    } catch (error) {
      toastError(error);
    }
  });

  return (
    <Card className="rounded-2xl border-gray-300 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-gray-900">
          Add an entry
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" noValidate onSubmit={submit}>
          <EntryFields
            control={form.control}
            symptoms={symptoms}
            timeOptional={onToday}
          />
          {problem && (
            <p role="alert" className="text-sm text-error">
              {problem}
            </p>
          )}
          <Button type="submit" disabled={!filled || saving}>
            Save entry
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

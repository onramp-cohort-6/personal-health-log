'use client';

import { Controller, type Control } from 'react-hook-form';
import type { Mood, SymptomResponse } from '@repo/contracts';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MoodPicker } from '@/components/diary/mood-picker';
import {
  SymptomPicker,
  type ChosenSymptom,
} from '@/components/diary/symptom-picker';

export interface EntryFieldValues {
  mood: Mood | null;
  note: string;
  time: string;
  symptoms: ChosenSymptom[];
}

interface Props<Request> {
  control: Control<EntryFieldValues, unknown, Request>;
  symptoms: SymptomResponse[];
  /** On today the time may stay empty, which means "now" */
  timeOptional: boolean;
  /** Distinguishes the add form from the edit panel when both are on the page */
  idPrefix?: string;
}

/** Mood, note, symptoms and time. Shared by adding and editing. */
export function EntryFields<Request>({
  control,
  symptoms,
  timeOptional,
  idPrefix = 'entry',
}: Props<Request>) {
  const noteId = `${idPrefix}-note`;
  const timeId = `${idPrefix}-time`;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Mood</Label>
        <Controller
          control={control}
          name="mood"
          render={({ field }) => (
            <MoodPicker value={field.value} onChange={field.onChange} />
          )}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={noteId}>Note</Label>
        <Textarea id={noteId} maxLength={1000} {...control.register('note')} />
      </div>
      <div className="space-y-2">
        <Label>Symptoms</Label>
        <Controller
          control={control}
          name="symptoms"
          render={({ field }) => (
            <SymptomPicker
              library={symptoms}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>
      <div className="max-w-40 space-y-2">
        <Label htmlFor={timeId}>Time</Label>
        <Input
          id={timeId}
          type="time"
          required={!timeOptional}
          {...control.register('time')}
        />
        {timeOptional && (
          <p className="text-xs text-gray-600">
            Leave empty to use the time now.
          </p>
        )}
      </div>
    </div>
  );
}

/** The part of the request that adding and editing share. */
export function entryRequestFields(values: EntryFieldValues) {
  return {
    mood: values.mood,
    note: values.note.trim() ? values.note : null,
    symptoms: values.symptoms.map(({ symptomId, name, severity }) =>
      symptomId ? { symptomId, severity } : { name, severity },
    ),
  };
}

export function hasEntryContent(values: EntryFieldValues): boolean {
  return Boolean(
    values.mood || values.note.trim() || values.symptoms.length > 0,
  );
}

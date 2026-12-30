'use client';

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

interface Props {
  values: EntryFieldValues;
  onChange: (values: EntryFieldValues) => void;
  symptoms: SymptomResponse[];
  /** On today the time may stay empty, which means "now" */
  timeOptional: boolean;
  /** Distinguishes the add form from the edit panel when both are on the page */
  idPrefix?: string;
}

/** Mood, note, symptoms and time. Shared by adding and editing. */
export function EntryFields({
  values,
  onChange,
  symptoms,
  timeOptional,
  idPrefix = 'entry',
}: Props) {
  const noteId = `${idPrefix}-note`;
  const timeId = `${idPrefix}-time`;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Mood</Label>
        <MoodPicker
          value={values.mood}
          onChange={(mood) => onChange({ ...values, mood })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={noteId}>Note</Label>
        <Textarea
          id={noteId}
          value={values.note}
          onChange={(e) => onChange({ ...values, note: e.target.value })}
          maxLength={1000}
        />
      </div>
      <div className="space-y-2">
        <Label>Symptoms</Label>
        <SymptomPicker
          library={symptoms}
          value={values.symptoms}
          onChange={(next) => onChange({ ...values, symptoms: next })}
        />
      </div>
      <div className="max-w-40 space-y-2">
        <Label htmlFor={timeId}>Time</Label>
        <Input
          id={timeId}
          type="time"
          value={values.time}
          onChange={(e) => onChange({ ...values, time: e.target.value })}
          required={!timeOptional}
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

export function hasEntryContent(values: EntryFieldValues): boolean {
  return Boolean(
    values.mood || values.note.trim() || values.symptoms.length > 0,
  );
}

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
}

/** Mood, note, symptoms and time. Shared by adding and, later, editing. */
export function EntryFields({
  values,
  onChange,
  symptoms,
  timeOptional,
}: Props) {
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
        <Label htmlFor="entry-note">Note</Label>
        <Textarea
          id="entry-note"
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
        <Label htmlFor="entry-time">Time</Label>
        <Input
          id="entry-time"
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

'use client';

import { useEffect, useState } from 'react';
import {
  entryUpdateRequestSchema,
  type EntryResponse,
  type SymptomResponse,
} from '@repo/contracts';
import { localFromMoment } from '@repo/time';
import { updateEntry } from '@/hooks/use-entries';
import { toast } from 'sonner';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  EntryFields,
  hasEntryContent,
  type EntryFieldValues,
} from '@/components/diary/entry-fields';

interface Props {
  clinicId: string;
  entry: EntryResponse | null;
  symptoms: SymptomResponse[];
  reloadDay: () => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
}

function valuesFrom(entry: EntryResponse): EntryFieldValues {
  return {
    mood: entry.mood,
    note: entry.note ?? '',
    time: localFromMoment(new Date(entry.occurredAt), entry.timeZone).time,
    symptoms: entry.symptoms.map((symptom) => ({
      symptomId: symptom.symptomId,
      label: symptom.name,
      severity: symptom.severity,
    })),
  };
}

/** Editing an entry. The date and the saved zone stay as they are. */
export function EntryPanel({
  clinicId,
  entry,
  symptoms,
  reloadDay,
  onOpenChange,
}: Props) {
  const [values, setValues] = useState<EntryFieldValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [timeError, setTimeError] = useState<string | null>(null);

  useEffect(() => {
    setValues(entry ? valuesFrom(entry) : null);
    setTimeError(null);
  }, [entry]);

  const submit = async () => {
    if (!entry || !values || !hasEntryContent(values) || saving) return;
    if (values.time === '') {
      setTimeError('Enter a time');
      return;
    }
    setTimeError(null);

    const parsed = entryUpdateRequestSchema.safeParse({
      time: values.time,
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
      await updateEntry(clinicId, entry.id, parsed.data, reloadDay);
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={entry !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Edit entry</SheetTitle>
          <SheetDescription>
            The date stays as saved. You can change the time.
          </SheetDescription>
        </SheetHeader>
        {values && (
          <div className="space-y-4 px-4">
            <EntryFields
              values={values}
              onChange={setValues}
              symptoms={symptoms}
              timeOptional={false}
              idPrefix="edit-entry"
            />
            {timeError && <p className="text-sm text-error">{timeError}</p>}
          </div>
        )}
        <SheetFooter>
          <Button
            type="button"
            onClick={submit}
            disabled={!values || !hasEntryContent(values) || saving}
          >
            Save changes
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

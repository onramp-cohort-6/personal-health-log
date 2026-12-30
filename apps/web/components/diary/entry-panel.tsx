'use client';

import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  entryUpdateRequestSchema,
  type EntryResponse,
  type EntryUpdateRequest,
  type SymptomResponse,
} from '@repo/contracts';
import { localFromMoment } from '@repo/time';
import { updateEntry } from '@/hooks/use-entries';
import { firstError, requestResolver } from '@/lib/request-form';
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
  entryRequestFields,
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

function valuesFrom(entry: EntryResponse | null): EntryFieldValues {
  if (!entry) return { mood: null, note: '', time: '', symptoms: [] };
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
  const form = useForm<EntryFieldValues, unknown, EntryUpdateRequest>({
    defaultValues: valuesFrom(entry),
    resolver: requestResolver(entryUpdateRequestSchema, (values) => ({
      ...entryRequestFields(values),
      time: values.time,
    })),
  });
  const filled = useWatch({ control: form.control, compute: hasEntryContent });
  const { errors, isSubmitting: saving } = form.formState;
  const problem = firstError(errors);

  useEffect(() => {
    if (entry) form.reset(valuesFrom(entry));
  }, [entry, form]);

  const submit = form.handleSubmit(async (body) => {
    if (!entry) return;
    try {
      await updateEntry(clinicId, entry.id, body, reloadDay);
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    }
  });

  return (
    <Sheet open={entry !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Edit entry</SheetTitle>
          <SheetDescription>
            The date stays as saved. You can change the time.
          </SheetDescription>
        </SheetHeader>
        <form className="contents" noValidate onSubmit={submit}>
          <div className="space-y-4 px-4">
            <EntryFields
              control={form.control}
              symptoms={symptoms}
              timeOptional={false}
              idPrefix="edit-entry"
            />
            {problem && (
              <p role="alert" className="text-sm text-error">
                {problem}
              </p>
            )}
          </div>
          <SheetFooter>
            <Button type="submit" disabled={!filled || saving}>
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
        </form>
      </SheetContent>
    </Sheet>
  );
}

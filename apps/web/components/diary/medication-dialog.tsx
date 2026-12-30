'use client';

import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import {
  medicationCreateRequestSchema,
  medicationUpdateRequestSchema,
  type DueDose,
  type MedicationCreateRequest,
  type MedicationUpdateRequest,
} from '@repo/contracts';
import { momentFromDiaryTime } from '@repo/time';
import { createMedication, updateMedication } from '@/hooks/use-medications';
import { browserTimeZone } from '@/hooks/use-today';
import { formatDiaryDay } from '@/lib/format';
import { firstError, requestResolver } from '@/lib/request-form';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Current = NonNullable<DueDose['current']>;

interface Props {
  clinicId: string;
  date: string;
  today: string;
  open: boolean;
  current: Current | null;
  due: DueDose[];
  reloadDay: () => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
}

type FormValues = {
  name: string;
  dose: string;
  times: { time: string }[];
  reason: string;
};

function emptyForm(): FormValues {
  return { name: '', dose: '', times: [{ time: '' }], reason: '' };
}

function fromCurrent(current: Current | null): FormValues {
  if (!current) return emptyForm();
  return {
    name: current.name,
    dose: current.dose ?? '',
    times:
      current.times.length > 0
        ? current.times.map((time) => ({ time }))
        : [{ time: '' }],
    reason: current.reason ?? '',
  };
}

type MedicationRequest = MedicationCreateRequest | MedicationUpdateRequest;

function requestFields(values: FormValues) {
  return {
    timeZone: browserTimeZone(),
    name: values.name,
    dose: values.dose.trim() === '' ? null : values.dose,
    times: values.times.map((item) => item.time).filter((time) => time !== ''),
    reason: values.reason.trim() === '' ? null : values.reason,
  };
}

function unrecordedPassed(due: DueDose[], currentId: string, today: string) {
  const now = new Date();
  return due.filter(
    (row) =>
      row.current?.id === currentId &&
      row.record === null &&
      momentFromDiaryTime(today, row.scheduledTime, browserTimeZone()) < now,
  );
}

/** Adding or editing a medication. Empty times means when needed. */
export function MedicationDialog({
  clinicId,
  date,
  today,
  open,
  current,
  due,
  reloadDay,
  onOpenChange,
}: Props) {
  const form = useForm<FormValues, unknown, MedicationRequest>({
    defaultValues: emptyForm(),
    resolver: current
      ? requestResolver(medicationUpdateRequestSchema, (values) => ({
          ...requestFields(values),
          updatedAt: new Date(current.updatedAt).toISOString(),
        }))
      : requestResolver(medicationCreateRequestSchema, (values) => ({
          ...requestFields(values),
          localDate: date,
        })),
  });
  const problem = firstError(form.formState.errors);
  const times = useFieldArray({ control: form.control, name: 'times' });
  const saving = form.formState.isSubmitting;
  const missed =
    current && date === today ? unrecordedPassed(due, current.id, today) : [];

  useEffect(() => {
    if (open) form.reset(fromCurrent(current));
  }, [open, current, form]);

  const submit = form.handleSubmit(async (body) => {
    if (new Set(body.times).size !== body.times.length) {
      form.setError('times', { message: 'The same time twice is refused.' });
      return;
    }
    try {
      if ('updatedAt' in body) {
        await updateMedication(clinicId, current!.id, body, reloadDay);
      } else {
        await createMedication(clinicId, body, reloadDay);
      }
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {current ? 'Edit medication' : 'Add medication'}
          </DialogTitle>
          <DialogDescription>
            Empty times means when needed.
            {!current && ` Start day: ${formatDiaryDay(date, today)}.`}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={submit}>
          <div className="space-y-1">
            <Label htmlFor="med-name">Name</Label>
            <Input id="med-name" maxLength={60} {...form.register('name')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="med-dose">Dose</Label>
            <Input id="med-dose" maxLength={40} {...form.register('dose')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="med-reason">Reason</Label>
            <Input
              id="med-reason"
              maxLength={80}
              {...form.register('reason')}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Times</p>
            {times.fields.map((field, index) => (
              <div key={field.id} className="flex gap-2">
                <Input
                  type="time"
                  aria-label={`Time ${index + 1}`}
                  {...form.register(`times.${index}.time`)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => times.remove(index)}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => times.append({ time: '' })}
            >
              Add time
            </Button>
          </div>
          {missed.length > 0 && (
            <p className="text-sm text-gray-600">
              Today&apos;s {missed[0]!.scheduledTime} dose isn&apos;t recorded.
              If you took it, record it before making this change. Otherwise it
              will be saved as the new dose.
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm text-error">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              Save medication
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

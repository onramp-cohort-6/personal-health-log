'use client';

import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import {
  medicationCreateRequestSchema,
  medicationUpdateRequestSchema,
  type DueDose,
} from '@repo/contracts';
import { momentFromDiaryTime } from '@repo/time';
import { createMedication, updateMedication } from '@/hooks/use-medications';
import { browserTimeZone } from '@/hooks/use-today';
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
  const form = useForm<FormValues>({
    defaultValues: emptyForm(),
  });
  const times = useFieldArray({ control: form.control, name: 'times' });
  const saving = form.formState.isSubmitting;
  const missed =
    current && date === today ? unrecordedPassed(due, current.id, today) : [];

  useEffect(() => {
    if (open) form.reset(fromCurrent(current));
  }, [open, current, form]);

  const submit = form.handleSubmit(async (values) => {
    const parsedTimes = values.times
      .map((item) => item.time)
      .filter((time) => time !== '');
    if (new Set(parsedTimes).size !== parsedTimes.length) {
      form.setError('times', { message: 'The same time twice is refused.' });
      return;
    }
    const fields = {
      name: values.name,
      dose: values.dose.trim() === '' ? null : values.dose,
      times: parsedTimes,
      reason: values.reason.trim() === '' ? null : values.reason,
    };
    const refuse = (error: { issues: { message: string }[] }) =>
      form.setError('root', {
        message: error.issues[0]?.message ?? 'Check the medication',
      });
    try {
      if (current) {
        const body = medicationUpdateRequestSchema.safeParse({
          timeZone: browserTimeZone(),
          updatedAt: new Date(current.updatedAt).toISOString(),
          ...fields,
        });
        if (!body.success) return refuse(body.error);
        await updateMedication(clinicId, current.id, body.data, reloadDay);
      } else {
        const body = medicationCreateRequestSchema.safeParse({
          localDate: date,
          timeZone: browserTimeZone(),
          ...fields,
        });
        if (!body.success) return refuse(body.error);
        await createMedication(clinicId, body.data, reloadDay);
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
            Empty times means when needed. The start day is the day on screen.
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
            {form.formState.errors.times && (
              <p className="text-sm text-error">
                {form.formState.errors.times.message}
              </p>
            )}
          </div>
          {missed.length > 0 && (
            <p className="text-sm text-gray-600">
              Today&apos;s {missed[0]!.scheduledTime} dose isn&apos;t recorded.
              If you took it, record it before making this change. Otherwise it
              will be saved as the new dose.
            </p>
          )}
          {form.formState.errors.root && (
            <p role="alert" className="text-sm text-error">
              {form.formState.errors.root.message}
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

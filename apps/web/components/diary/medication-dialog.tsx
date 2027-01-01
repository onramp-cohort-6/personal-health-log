'use client';

import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import {
  medicationCreateRequestSchema,
  medicationUpdateRequestSchema,
  type DueDose,
  type MedicationCreateRequest,
  type MedicationListResponse,
  type MedicationResponse,
  type MedicationUpdateRequest,
} from '@repo/contracts';
import { momentFromDiaryTime } from '@repo/time';
import { createMedication, updateMedication } from '@/hooks/use-medications';
import { browserTimeZone } from '@/hooks/use-today';
import { formatDiaryDay } from '@/lib/format';
import { firstError, requestResolver } from '@/lib/request-form';
import { sameName } from '@/lib/same-name';
import { toastError } from '@/lib/toast-error';
import { ConfirmDialog } from '@/components/diary/confirm-dialog';
import { medicationLabel } from '@/components/diary/dose-row';
import { scheduleOf } from '@/components/diary/medication-item';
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
  /** Missing while it loads, or when that failed. Adding waits for it. */
  medications: MedicationListResponse['medications'] | undefined;
  listError?: Error;
  reloadList?: () => Promise<unknown>;
  reloadDay: () => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
}

type FormValues = {
  name: string;
  dose: string;
  instructions: string;
  times: { time: string }[];
  reason: string;
};

function emptyForm(): FormValues {
  return {
    name: '',
    dose: '',
    instructions: '',
    times: [{ time: '' }],
    reason: '',
  };
}

function fromCurrent(current: Current | null): FormValues {
  if (!current) return emptyForm();
  return {
    name: current.name,
    dose: current.dose ?? '',
    instructions: current.instructions ?? '',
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
    instructions:
      values.instructions.trim() === '' ? null : values.instructions,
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
  medications,
  listError,
  reloadList,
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
  const [twice, setTwice] = useState<{
    body: MedicationCreateRequest;
    taken: MedicationResponse;
  } | null>(null);
  const [adding, setAdding] = useState(false);
  const problem = firstError(form.formState.errors);
  const times = useFieldArray({ control: form.control, name: 'times' });
  const saving = form.formState.isSubmitting;
  const waiting = !current && !medications;
  const missed =
    current && date === today ? unrecordedPassed(due, current.id, today) : [];

  useEffect(() => {
    if (open) form.reset(fromCurrent(current));
  }, [open, current, form]);

  const add = async (body: MedicationCreateRequest) => {
    try {
      await createMedication(clinicId, body, reloadDay);
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    }
  };

  const submit = form.handleSubmit(async (body) => {
    if (new Set(body.times).size !== body.times.length) {
      form.setError('times', { message: 'The same time twice is refused.' });
      return;
    }
    if (!('updatedAt' in body)) {
      const taken = medications
        ?.map(({ versions }) => versions[0]!)
        .find((row) => !row.endedOn && sameName(row.name, body.name));
      if (taken) setTwice({ body, taken });
      else await add(body);
      return;
    }
    try {
      await updateMedication(clinicId, current!.id, body, reloadDay);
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
            <Label htmlFor="med-instructions">Instructions</Label>
            <Input
              id="med-instructions"
              maxLength={200}
              placeholder="For example: after a meal"
              {...form.register('instructions')}
            />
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
          {waiting && listError && (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-error">
                Your medications did not load. They are needed to check that you
                don&apos;t add one twice.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void reloadList?.()}
              >
                Try again
              </Button>
            </div>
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
            <Button type="submit" disabled={saving || waiting}>
              Save medication
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <ConfirmDialog
        open={twice !== null}
        title={
          twice
            ? `You already take ${medicationLabel(twice.taken.name, twice.taken.dose)}`
            : ''
        }
        description={twice ? `${scheduleOf(twice.taken)}. Add it anyway?` : ''}
        confirmLabel="Add anyway"
        confirming={adding}
        destructive={false}
        onConfirm={async () => {
          if (!twice || adding) return;
          setAdding(true);
          await add(twice.body);
          setAdding(false);
          setTwice(null);
        }}
        onOpenChange={(next) => {
          if (!next && !adding) setTwice(null);
        }}
      />
    </Dialog>
  );
}

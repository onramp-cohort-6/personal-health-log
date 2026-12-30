'use client';

import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  sleepCreateRequestSchema,
  type SleepCreateRequest,
  type SleepResponse,
} from '@repo/contracts';
import { localFromMoment, sleepPeriod } from '@repo/time';
import { createSleep, updateSleep } from '@/hooks/use-sleep';
import { browserTimeZone } from '@/hooks/use-today';
import { formatSleepSpan } from '@/lib/format';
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

interface SleepFields {
  bedTime: string;
  wokeTime: string;
}

interface Props {
  clinicId: string;
  date: string;
  today: string;
  open: boolean;
  period: SleepResponse | null;
  reloadDay: () => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
}

const AFTER_MIDNIGHT =
  'Woke up after midnight tonight? You can add that sleep from 4 am.';

function timesFrom(period: SleepResponse | null) {
  if (!period) return { bedTime: '', wokeTime: '' };
  return {
    bedTime: localFromMoment(new Date(period.bedAt), period.timeZone).time,
    wokeTime: localFromMoment(new Date(period.wokeAt), period.timeZone).time,
  };
}

/** Adding or editing one sleep period. The wake date is the day on screen. */
export function SleepDialog({
  clinicId,
  date,
  today,
  open,
  period,
  reloadDay,
  onOpenChange,
}: Props) {
  const form = useForm<SleepFields, unknown, SleepCreateRequest>({
    defaultValues: timesFrom(period),
    resolver: requestResolver(sleepCreateRequestSchema, (times) => ({
      ...times,
      localDate: date,
      timeZone: browserTimeZone(),
    })),
  });
  const { bedTime = '', wokeTime = '' } = useWatch({ control: form.control });
  const { errors, isSubmitting: saving } = form.formState;
  const problem = firstError(errors);
  const zone = period?.timeZone ?? browserTimeZone();
  const preview =
    bedTime && wokeTime ? sleepPeriod(date, bedTime, wokeTime, zone) : null;
  const afterMidnight =
    date === today &&
    localFromMoment(new Date(), browserTimeZone()).time < '04:00';

  useEffect(() => {
    if (open) form.reset(timesFrom(period));
  }, [period, open, form]);

  const submit = form.handleSubmit(async (body) => {
    try {
      if (period) {
        await updateSleep(
          clinicId,
          period.id,
          { bedTime: body.bedTime, wokeTime: body.wokeTime },
          reloadDay,
        );
      } else {
        await createSleep(clinicId, body, reloadDay);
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
          <DialogTitle>{period ? 'Edit sleep' : 'Add sleep'}</DialogTitle>
          <DialogDescription>
            The day is the date you woke up.
          </DialogDescription>
        </DialogHeader>
        <form className="contents" onSubmit={submit}>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="sleep-bed">Fell asleep</Label>
              <Input id="sleep-bed" type="time" {...form.register('bedTime')} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sleep-woke">Woke up</Label>
              <Input
                id="sleep-woke"
                type="time"
                {...form.register('wokeTime')}
              />
            </div>
            {preview?.ok && (
              <p className="text-sm text-gray-600">
                {formatSleepSpan(
                  preview.period.bedDate,
                  preview.period.bedTime,
                  preview.period.wokeDate,
                  preview.period.wokeTime,
                  preview.period.minutes,
                )}
              </p>
            )}
            {preview && !preview.ok && (
              <p className="text-sm text-error">{preview.message}</p>
            )}
            {problem && (
              <p role="alert" className="text-sm text-error">
                {problem}
              </p>
            )}
            {afterMidnight && !period && (
              <p className="text-sm text-gray-600">{AFTER_MIDNIGHT}</p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!preview?.ok || saving}>
              Save sleep
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

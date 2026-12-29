'use client';

import { useEffect, useState } from 'react';
import {
  sleepCreateRequestSchema,
  sleepUpdateRequestSchema,
  type SleepResponse,
} from '@repo/contracts';
import { localFromMoment, sleepPeriod } from '@repo/time';
import { createSleep, updateSleep } from '@/hooks/use-sleep';
import { browserTimeZone } from '@/hooks/use-today';
import { formatSleepSpan } from '@/lib/format';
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
  const [bedTime, setBedTime] = useState('');
  const [wokeTime, setWokeTime] = useState('');
  const [saving, setSaving] = useState(false);
  const zone = period?.timeZone ?? browserTimeZone();
  const preview =
    bedTime && wokeTime ? sleepPeriod(date, bedTime, wokeTime, zone) : null;
  const afterMidnight =
    date === today &&
    localFromMoment(new Date(), browserTimeZone()).time < '04:00';

  useEffect(() => {
    const next = timesFrom(period);
    setBedTime(next.bedTime);
    setWokeTime(next.wokeTime);
  }, [period, open]);

  const submit = async () => {
    if (!preview?.ok || saving) return;
    setSaving(true);
    try {
      if (period) {
        const parsed = sleepUpdateRequestSchema.parse({ bedTime, wokeTime });
        await updateSleep(clinicId, period.id, parsed, reloadDay);
      } else {
        const parsed = sleepCreateRequestSchema.parse({
          localDate: date,
          timeZone: browserTimeZone(),
          bedTime,
          wokeTime,
        });
        await createSleep(clinicId, parsed, reloadDay);
      }
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{period ? 'Edit sleep' : 'Add sleep'}</DialogTitle>
          <DialogDescription>
            The day is the date you woke up.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="sleep-bed">Fell asleep</Label>
            <Input
              id="sleep-bed"
              type="time"
              value={bedTime}
              onChange={(e) => setBedTime(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sleep-woke">Woke up</Label>
            <Input
              id="sleep-woke"
              type="time"
              value={wokeTime}
              onChange={(e) => setWokeTime(e.target.value)}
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
          <Button
            type="button"
            disabled={!preview?.ok || saving}
            onClick={submit}
          >
            Save sleep
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

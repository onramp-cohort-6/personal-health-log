'use client';

import { useEffect, useState } from 'react';
import type { DoseStatus } from '@repo/contracts';
import {
  DIARY_DAY_START,
  calendarDateOfDose,
  isMoreThanFourHoursEarly,
  localFromMoment,
  momentFromDoseTime,
} from '@repo/time';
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

export interface DoseDialogState {
  title: string;
  description: string;
  scheduledTime: string | null;
  status: DoseStatus;
  time: string;
  nextMorning: boolean;
  askStatus: boolean;
  date: string;
  timeZone: string;
}

interface Props {
  state: DoseDialogState | null;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (value: {
    status: DoseStatus;
    time: string;
    nextMorning: boolean;
  }) => void;
}

function morningAfter(date: string, time: string, nextMorning: boolean) {
  return nextMorning && time >= DIARY_DAY_START
    ? calendarDateOfDose(date, time, true)
    : date;
}

/** Asks for a dose time, and for Taken or Skipped when correcting. */
export function DoseDialog({ state, saving, onOpenChange, onSave }: Props) {
  const [status, setStatus] = useState<DoseStatus>('TAKEN');
  const [time, setTime] = useState('');
  const [nextMorning, setNextMorning] = useState(false);
  const [askMorning, setAskMorning] = useState(false);

  useEffect(() => {
    if (!state) return;
    setStatus(state.status);
    setTime(state.time);
    setNextMorning(state.nextMorning);
    setAskMorning(false);
  }, [state]);

  if (!state) return null;

  const takenAt =
    status === 'TAKEN' && time
      ? momentFromDoseTime(state.date, time, state.timeZone, nextMorning)
      : null;
  const ambiguous =
    status === 'TAKEN' &&
    time >= DIARY_DAY_START &&
    state.scheduledTime !== null &&
    isMoreThanFourHoursEarly(
      state.date,
      state.scheduledTime,
      momentFromDoseTime(state.date, time, state.timeZone, false),
      state.timeZone,
    );

  const submit = () => {
    if (status === 'TAKEN' && !time) return;
    if (ambiguous && !askMorning && !nextMorning) {
      setAskMorning(true);
      return;
    }
    onSave({
      status,
      time,
      nextMorning: status === 'TAKEN' ? nextMorning : false,
    });
  };

  return (
    <Dialog open={state !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{state.title}</DialogTitle>
          <DialogDescription>{state.description}</DialogDescription>
        </DialogHeader>
        {askMorning ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-900">
              {time} could be this morning or the morning after.
            </p>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setNextMorning(false);
                  setAskMorning(false);
                }}
              >
                This morning
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setNextMorning(true);
                  setAskMorning(false);
                }}
              >
                The morning after
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {state.askStatus && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Answer</legend>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="dose-status"
                    checked={status === 'SKIPPED'}
                    onChange={() => setStatus('SKIPPED')}
                  />
                  Skipped
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="dose-status"
                    checked={status === 'TAKEN'}
                    onChange={() => setStatus('TAKEN')}
                  />
                  Taken
                </label>
              </fieldset>
            )}
            {status === 'TAKEN' && (
              <div className="space-y-1">
                <Label htmlFor="dose-time">Taken at</Label>
                <Input
                  id="dose-time"
                  type="time"
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setNextMorning(false);
                  }}
                />
              </div>
            )}
            {takenAt && (
              <p className="text-sm text-gray-600">
                Saved as {localFromMoment(takenAt, state.timeZone).time} on{' '}
                {morningAfter(state.date, time, nextMorning)}
              </p>
            )}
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
          {!askMorning && (
            <Button
              type="button"
              disabled={saving || (status === 'TAKEN' && !time)}
              onClick={submit}
            >
              Save
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

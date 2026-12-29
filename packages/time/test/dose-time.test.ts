import { describe, expect, it } from 'vitest';
import {
  dueTimesAfterChange,
  isMoreThanFourHoursEarly,
  momentFromDoseTime,
  nearestTime,
} from '../src';

const BEIRUT = 'Asia/Beirut';

describe('nearestTime', () => {
  it('picks the nearer time, and the earlier one on a tie', () => {
    expect(nearestTime('08:00', ['09:00', '21:00'])).toBe('09:00');
    expect(nearestTime('14:00', ['09:00', '21:00'])).toBe('09:00');
    expect(nearestTime('15:00', ['09:00', '21:00'])).toBe('09:00');
  });

  it('orders 00:30 after 23:00', () => {
    expect(nearestTime('23:00', ['00:30', '20:00'])).toBe('00:30');
  });
});

describe('dueTimesAfterChange', () => {
  it('lets several doses cover the same new time', () => {
    expect(
      dueTimesAfterChange(
        ['08:00', '14:00', '20:00'],
        ['09:00', '21:00'],
        [
          { scheduledTime: '08:00', status: 'TAKEN' },
          { scheduledTime: '14:00', status: 'TAKEN' },
        ],
      ),
    ).toEqual(['21:00']);
  });

  it('keeps 20:00 due when the old 20:00 dose was not taken', () => {
    expect(
      dueTimesAfterChange(
        ['08:00', '20:00'],
        ['20:00'],
        [{ scheduledTime: '08:00', status: 'TAKEN' }],
      ),
    ).toEqual(['20:00']);
  });

  it('counts a once-a-day morning dose towards the new evening time', () => {
    expect(
      dueTimesAfterChange(
        ['08:00'],
        ['20:00'],
        [{ scheduledTime: '08:00', status: 'TAKEN' }],
      ),
    ).toEqual([]);
  });

  it('counts a skipped dose only when its time stays the same', () => {
    expect(
      dueTimesAfterChange(
        ['08:00', '20:00'],
        ['20:00'],
        [{ scheduledTime: '08:00', status: 'SKIPPED' }],
      ),
    ).toEqual(['20:00']);
    expect(
      dueTimesAfterChange(
        ['08:00', '20:00'],
        ['08:00', '20:00'],
        [{ scheduledTime: '08:00', status: 'SKIPPED' }],
      ),
    ).toEqual(['20:00']);
  });

  it('matches nothing when switching to or from when needed', () => {
    expect(
      dueTimesAfterChange(
        ['08:00'],
        [],
        [{ scheduledTime: '08:00', status: 'TAKEN' }],
      ),
    ).toEqual([]);
    expect(dueTimesAfterChange([], ['20:00'], [])).toEqual(['20:00']);
  });
});

describe('momentFromDoseTime', () => {
  it('reads 00:20 on Sunday as Monday 00:20', () => {
    expect(
      momentFromDoseTime('2026-12-20', '00:20', BEIRUT).toISOString(),
    ).toBe('2026-12-20T22:20:00.000Z');
  });

  it('reads nextMorning 08:30 as the morning after', () => {
    expect(
      momentFromDoseTime('2026-12-20', '08:30', BEIRUT, true).toISOString(),
    ).toBe('2026-12-21T06:30:00.000Z');
  });
});

describe('isMoreThanFourHoursEarly', () => {
  it('is true more than 4 hours before the scheduled time', () => {
    const taken = momentFromDoseTime('2026-12-20', '09:00', BEIRUT);
    expect(isMoreThanFourHoursEarly('2026-12-20', '20:00', taken, BEIRUT)).toBe(
      true,
    );
  });

  it('is false at 4 hours early', () => {
    const taken = momentFromDoseTime('2026-12-20', '16:00', BEIRUT);
    expect(isMoreThanFourHoursEarly('2026-12-20', '20:00', taken, BEIRUT)).toBe(
      false,
    );
  });
});

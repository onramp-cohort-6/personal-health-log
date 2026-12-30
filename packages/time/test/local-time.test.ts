import { describe, expect, it } from 'vitest';
import {
  calendarDateOf,
  diaryDayOf,
  diaryToday,
  isInTheFuture,
  localFromMoment,
  momentFromDiaryTime,
  momentFromLocal,
  nextDay,
  previousDay,
} from '../src';

const BEIRUT = 'Asia/Beirut';
const MELBOURNE = 'Australia/Melbourne';

describe('local time and zones', () => {
  it('turns a local time into a moment and back', () => {
    const moment = momentFromLocal('2026-12-20', '13:00', BEIRUT);
    expect(moment.toISOString()).toBe('2026-12-20T11:00:00.000Z');
    expect(localFromMoment(moment, BEIRUT)).toEqual({
      date: '2026-12-20',
      time: '13:00',
    });
  });

  it('keeps the same clock time on different moments in two zones', () => {
    const beirut = momentFromLocal('2026-12-20', '13:00', BEIRUT);
    const melbourne = momentFromLocal('2026-12-20', '13:00', MELBOURNE);
    expect(beirut.toISOString()).not.toBe(melbourne.toISOString());
    expect(localFromMoment(melbourne, MELBOURNE).time).toBe('13:00');
  });
});

describe('the diary day', () => {
  it('keeps 03:59 on the day before, and 04:00 on the new day', () => {
    expect(calendarDateOf('2026-12-20', '03:59')).toBe('2026-12-21');
    expect(calendarDateOf('2026-12-20', '04:00')).toBe('2026-12-20');
    expect(
      diaryDayOf(momentFromLocal('2026-12-21', '03:59', BEIRUT), BEIRUT),
    ).toBe('2026-12-20');
    expect(
      diaryDayOf(momentFromLocal('2026-12-21', '04:00', BEIRUT), BEIRUT),
    ).toBe('2026-12-21');
  });

  it('saves 00:20 on Sunday as Monday 00:20, under Sunday', () => {
    const moment = momentFromDiaryTime('2026-12-20', '00:20', BEIRUT);
    expect(localFromMoment(moment, BEIRUT)).toEqual({
      date: '2026-12-21',
      time: '00:20',
    });
    expect(diaryDayOf(moment, BEIRUT)).toBe('2026-12-20');
  });

  it('moves to the next diary day at 4 am', () => {
    const before = momentFromLocal('2026-12-21', '03:59', BEIRUT);
    const after = momentFromLocal('2026-12-21', '04:00', BEIRUT);
    expect(diaryToday(BEIRUT, before)).toBe('2026-12-20');
    expect(diaryToday(BEIRUT, after)).toBe('2026-12-21');
  });

  it('walks to the next and previous day', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(previousDay('2026-01-01')).toBe('2025-12-31');
  });
});

describe('clock changes in Beirut', () => {
  it('moves a skipped time forward on 29 March 2026', () => {
    const moment = momentFromLocal('2026-03-29', '00:30', BEIRUT);
    expect(localFromMoment(moment, BEIRUT)).toEqual({
      date: '2026-03-29',
      time: '01:30',
    });
  });

  it('takes the first of a repeated time when the clocks go back', () => {
    const moment = momentFromLocal('2026-10-24', '23:30', BEIRUT);
    // 23:30 happens twice that night. The later one would be 21:30 UTC.
    expect(moment.toISOString()).toBe('2026-10-24T20:30:00.000Z');
    expect(localFromMoment(moment, BEIRUT)).toEqual({
      date: '2026-10-24',
      time: '23:30',
    });
  });
});

describe('the future', () => {
  const now = new Date('2026-12-20T11:00:00.000Z');

  it('allows a minute or two, and refuses a later time', () => {
    expect(isInTheFuture(new Date('2026-12-20T11:02:00.000Z'), now)).toBe(
      false,
    );
    expect(isInTheFuture(new Date('2026-12-20T11:02:00.001Z'), now)).toBe(true);
  });
});

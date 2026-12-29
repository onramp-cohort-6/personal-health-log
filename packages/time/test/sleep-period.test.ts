import { describe, expect, it } from 'vitest';
import { localFromMoment, sleepPeriod } from '../src';

const BEIRUT = 'Asia/Beirut';

describe('sleepPeriod', () => {
  it('reads a night that starts the evening before', () => {
    const result = sleepPeriod('2026-12-20', '23:30', '07:00', BEIRUT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.period.bedDate).toBe('2026-12-19');
    expect(result.period.wokeDate).toBe('2026-12-20');
    expect(result.period.minutes).toBe(7 * 60 + 30);
    expect(localFromMoment(result.period.bedAt, BEIRUT)).toEqual({
      date: '2026-12-19',
      time: '23:30',
    });
  });

  it('reads a nap on the same day', () => {
    const result = sleepPeriod('2026-12-20', '14:00', '14:40', BEIRUT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.period.bedDate).toBe('2026-12-20');
    expect(result.period.minutes).toBe(40);
  });

  it('keeps waking at 03:00 on the calendar date, without the 4 am rule', () => {
    const result = sleepPeriod('2026-12-20', '22:00', '03:00', BEIRUT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(localFromMoment(result.period.wokeAt, BEIRUT)).toEqual({
      date: '2026-12-20',
      time: '03:00',
    });
  });

  it('refuses two equal times', () => {
    expect(sleepPeriod('2026-12-20', '07:00', '07:00', BEIRUT)).toEqual({
      ok: false,
      message: 'Fell asleep and woke up cannot be the same time.',
    });
  });

  it('refuses a skipped time after the clocks go forward', () => {
    expect(sleepPeriod('2026-03-29', '00:40', '01:20', BEIRUT)).toEqual({
      ok: false,
      message: '00:40 did not exist that night.',
    });
  });

  it('keeps the length right when the clocks go back', () => {
    const result = sleepPeriod('2026-10-25', '23:00', '07:00', BEIRUT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 23:00 on 24 October to 07:00 on 25 October, with an extra hour that night
    expect(result.period.minutes).toBe(9 * 60);
  });
});

import { dateFromDay, dayFromDate } from './local-time';

describe('local-time helpers', () => {
  it('converts a diary day to a database date and back', () => {
    expect(dayFromDate(dateFromDay('2026-12-20'))).toBe('2026-12-20');
  });
});

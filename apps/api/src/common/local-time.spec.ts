import { BadRequestException } from '@nestjs/common';
import { dateFromDay, dayFromDate, refuseFuture } from './local-time';

describe('local-time helpers', () => {
  it('converts a diary day to a database date and back', () => {
    expect(dayFromDate(dateFromDay('2026-12-20'))).toBe('2026-12-20');
  });

  it('refuses a time more than two minutes ahead', () => {
    const now = new Date('2026-12-20T11:00:00.000Z');
    expect(() =>
      refuseFuture(new Date('2026-12-20T11:02:00.000Z'), now),
    ).not.toThrow();
    expect(() =>
      refuseFuture(new Date('2026-12-20T11:03:00.000Z'), now),
    ).toThrow(BadRequestException);
  });
});

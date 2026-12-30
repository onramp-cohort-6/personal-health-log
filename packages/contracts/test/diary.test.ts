import { describe, expect, it } from 'vitest';
import { localDateSchema } from '../src';

describe('localDateSchema', () => {
  it.each(['1900-01-01', '2028-02-29'])('accepts %s', (date) => {
    expect(localDateSchema.safeParse(date).success).toBe(true);
  });

  it.each(['0100-01-01', '2026-02-29', '2026-13-01', '29-12-2026'])(
    'refuses %s',
    (date) => {
      expect(localDateSchema.safeParse(date).success).toBe(false);
    },
  );
});

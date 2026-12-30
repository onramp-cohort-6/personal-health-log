import { describe, expect, it, vi } from 'vitest';
import { afterSave } from '../lib/after-save';
import { ApiError } from '../lib/api';

describe('afterSave', () => {
  it('reloads once after a save', async () => {
    const reload = vi.fn(() => Promise.resolve());
    await afterSave(() => Promise.resolve(), reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, 1],
    [404, 1],
    [409, 1],
    [400, 0],
    [500, 0],
  ])(
    'after status %i, reloads %i times and passes the error on',
    async (status, times) => {
      const reload = vi.fn(() => Promise.resolve());
      const refused = new ApiError(status, 'Refused');
      await expect(
        afterSave(() => Promise.reject(refused), reload),
      ).rejects.toBe(refused);
      expect(reload).toHaveBeenCalledTimes(times);
    },
  );
});

import { ApiError } from '@/lib/api';

/**
 * The page may be out of date: no answer arrived (0), so the save may have
 * worked, or the API says that something is gone (404) or has changed (409).
 */
const MAY_BE_OLD = [0, 404, 409];

/** Reloads the page's data after a save, and when a refusal calls for it. */
export async function afterSave(
  save: () => Promise<unknown>,
  reload: () => Promise<unknown>,
) {
  try {
    await save();
  } catch (error) {
    if (error instanceof ApiError && MAY_BE_OLD.includes(error.status)) {
      await reload();
    }
    throw error;
  }
  await reload();
}

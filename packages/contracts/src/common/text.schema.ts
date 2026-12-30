import { z } from 'zod';

/**
 * Text a person typed. Postgres cannot store a null character, so it is
 * refused here with a message instead of failing in the database.
 */
export const textSchema = z
  .string()
  .trim()
  .refine(
    (value) => !value.includes('\u0000'),
    'Remove the invisible character and try again',
  );

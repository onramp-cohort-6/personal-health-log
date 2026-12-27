import { z } from 'zod';

// A clinic's or person's name. Names appear in emails to people outside the
// clinic, so they may not carry a link, a line break or invisible characters.
// Mail programs turn even "example.com" into a link, so a dot inside a word is
// refused too. "J. Smith" is fine.
export const nameSchema = z
  .string()
  .trim()
  .min(2, 'Enter at least 2 characters')
  .max(100, 'Use at most 100 characters')
  // The two exceptions join letters in Persian and other scripts
  .regex(
    /^(?:[^\p{C}\p{Zl}\p{Zp}]|\u200C|\u200D)*$/u,
    'Use a single line of plain text',
  )
  .regex(/[\p{L}\p{N}]/u, 'Use at least one letter or number')
  .regex(
    /^(?!.*(:\/\/|[\p{L}\p{N}]\.\p{L}{2})).*$/u,
    'The name cannot contain a link. Put a space after a dot',
  );

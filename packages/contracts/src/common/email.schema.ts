import { z } from 'zod';

// People are looked up by lowercase email, so clean it before checking it
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address'));

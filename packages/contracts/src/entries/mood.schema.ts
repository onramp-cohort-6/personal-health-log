import { z } from 'zod';

export const moodSchema = z
  .number()
  .int()
  .min(1, 'Choose a mood from 1 to 5')
  .max(5, 'Choose a mood from 1 to 5');
export type Mood = z.infer<typeof moodSchema>;

/** Mood names, shared by the diary screen and search. */
export const MOOD_NAMES = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const;

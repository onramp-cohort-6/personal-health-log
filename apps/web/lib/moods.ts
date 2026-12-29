import type { LucideIcon } from 'lucide-react';
import { Annoyed, Frown, Laugh, Meh, Smile } from 'lucide-react';
import { MOOD_NAMES, type Mood } from '@repo/contracts';

const ICONS: LucideIcon[] = [Frown, Annoyed, Meh, Smile, Laugh];

/** Moods 1 to 5, with the names from the contracts and an icon for each */
export const MOODS: { score: Mood; label: string; icon: LucideIcon }[] =
  MOOD_NAMES.map((label, index) => ({
    score: (index + 1) as Mood,
    label,
    icon: ICONS[index]!,
  }));

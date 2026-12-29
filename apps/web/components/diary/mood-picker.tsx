'use client';

import type { Mood } from '@repo/contracts';
import { MOODS } from '@/lib/moods';
import { cn } from '@/lib/utils';

interface Props {
  value: Mood | null;
  onChange: (mood: Mood | null) => void;
}

/** Five moods. Choosing the same one again clears it. */
export function MoodPicker({ value, onChange }: Props) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {MOODS.map(({ score, label, icon: Icon }) => {
        const selected = value === score;
        return (
          <button
            key={score}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? null : score)}
            className={cn(
              'flex flex-col items-center gap-1 rounded-xl border-2 bg-white py-3 text-xs font-semibold text-gray-700',
              selected
                ? 'border-primary-base text-primary-base'
                : 'border-gray-300',
            )}
          >
            <Icon className="h-6 w-6" strokeWidth={1.5} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

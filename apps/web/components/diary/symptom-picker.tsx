'use client';

import { useState } from 'react';
import type { SymptomResponse } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface ChosenSymptom {
  symptomId?: string;
  name?: string;
  label: string;
  severity: number;
}

interface Props {
  library: SymptomResponse[];
  value: ChosenSymptom[];
  onChange: (symptoms: ChosenSymptom[]) => void;
}

const SEVERITIES = [1, 2, 3, 4, 5];

const oneSpace = (name: string) => name.trim().replace(/\s+/g, ' ');

function sameName(a: string, b: string) {
  return oneSpace(a).toLowerCase() === oneSpace(b).toLowerCase();
}

/** Chips for the library and the patient's own names, plus a typed name. */
export function SymptomPicker({ library, value, onChange }: Props) {
  const [typed, setTyped] = useState('');

  const selected = (chip: {
    symptomId?: string;
    name?: string;
    label: string;
  }) =>
    value.find((item) =>
      chip.symptomId
        ? item.symptomId === chip.symptomId
        : item.name
          ? sameName(item.name, chip.label)
          : false,
    );

  const toggle = (chip: {
    symptomId?: string;
    name?: string;
    label: string;
  }) => {
    const current = selected(chip);
    if (current) {
      onChange(value.filter((item) => item !== current));
      return;
    }
    onChange([
      ...value,
      {
        symptomId: chip.symptomId,
        name: chip.name,
        label: chip.label,
        severity: 3,
      },
    ]);
  };

  const addTyped = () => {
    const name = oneSpace(typed);
    if (!name) return;
    const existing = library.find((symptom) => sameName(symptom.name, name));
    if (existing) {
      if (!selected({ symptomId: existing.id, label: existing.name })) {
        toggle({ symptomId: existing.id, label: existing.name });
      }
    } else if (!selected({ name, label: name })) {
      toggle({ name, label: name });
    }
    setTyped('');
  };

  const extra = value.filter(
    (item) => item.name && !library.some((s) => sameName(s.name, item.name!)),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {library.map((symptom) => {
          const current = selected({
            symptomId: symptom.id,
            label: symptom.name,
          });
          return (
            <button
              key={symptom.id}
              type="button"
              aria-pressed={Boolean(current)}
              onClick={() =>
                toggle({ symptomId: symptom.id, label: symptom.name })
              }
              className={cn(
                'rounded-full border px-3 py-1 text-sm',
                current
                  ? 'border-primary-base bg-primary-100 text-primary-base'
                  : 'border-gray-300 bg-white text-gray-700',
              )}
            >
              {symptom.name}
            </button>
          );
        })}
        {extra.map((item) => (
          <button
            key={item.name}
            type="button"
            aria-pressed
            onClick={() => toggle({ name: item.name, label: item.label })}
            className="rounded-full border border-primary-base bg-primary-100 px-3 py-1 text-sm text-primary-base"
          >
            {item.label}
          </button>
        ))}
      </div>

      {value.map((item) => (
        <div key={item.symptomId ?? item.name} className="space-y-1">
          <Label className="text-gray-700">{item.label} severity</Label>
          <div className="flex gap-1">
            {SEVERITIES.map((severity) => (
              <button
                key={severity}
                type="button"
                aria-label={`${item.label} severity ${severity}`}
                aria-pressed={item.severity === severity}
                onClick={() =>
                  onChange(
                    value.map((chosen) =>
                      chosen === item ? { ...chosen, severity } : chosen,
                    ),
                  )
                }
                className={cn(
                  'h-8 w-8 rounded-lg border text-sm',
                  item.severity === severity
                    ? 'border-primary-base bg-primary-100 text-primary-base'
                    : 'border-gray-300 bg-white text-gray-700',
                )}
              >
                {severity}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="flex gap-2">
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the symptom, and does not save the entry
            if (e.key !== 'Enter') return;
            // This Enter only confirms a word, as when typing Japanese. Safari
            // gives it the key code 229 instead of isComposing.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            addTyped();
          }}
          placeholder="Add a symptom"
          aria-label="Add a symptom"
          maxLength={40}
        />
        <Button type="button" variant="outline" onClick={addTyped}>
          Add
        </Button>
      </div>
    </div>
  );
}

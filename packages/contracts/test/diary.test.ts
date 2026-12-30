import { describe, expect, it } from 'vitest';
import { entryCreateRequestSchema, localDateSchema } from '../src';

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

const moment = {
  localDate: '2026-12-20',
  time: '13:00',
  timeZone: 'Asia/Beirut',
};

/** The message a patient would see, or null when the input is accepted */
const messageOf = (result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => (result.success ? null : result.error!.issues[0]!.message);

describe('entryCreateRequestSchema', () => {
  const symptoms = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ name: `S${i}`, severity: 1 }));

  it('accepts line breaks, emoji and 20 symptoms', () => {
    const entry = { ...moment, note: 'One\nTwo 🙂', symptoms: symptoms(20) };
    expect(entryCreateRequestSchema.parse(entry).note).toBe('One\nTwo 🙂');
  });

  it.each([
    [{ symptoms: symptoms(21) }, 'Add at most 20 symptoms'],
    [{ note: 'a\u0000b' }, 'Remove the invisible character and try again'],
    [{ note: 'x'.repeat(1001) }, 'Keep the note to 1000 characters or fewer'],
  ])('refuses too much or unreadable text', (fields, message) => {
    expect(
      messageOf(entryCreateRequestSchema.safeParse({ ...moment, ...fields })),
    ).toBe(message);
  });
});

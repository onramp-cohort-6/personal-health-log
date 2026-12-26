import { describe, expect, it } from 'vitest';
import { nameSchema } from '../src/common/name.schema';

describe('nameSchema', () => {
  it.each([
    'Lina',
    'Dr. John Smith',
    'J.R.R. Tolkien',
    "Anne-Marie O'Neil",
    'ليلى حداد',
    'علی\u200Cرضا', // an invisible joiner that Persian spelling needs
  ])('accepts %s', (name) => {
    expect(nameSchema.safeParse(name).success).toBe(true);
  });

  it.each([
    'evil.com',
    'Visit evil.example now',
    'https://1',
    'lina@olive.test',
    'Two\u2028lines',
    'Li\u202Ena', // turns the text after it around
    'Li\u200Bna', // an invisible space
    '\u200C\u200D',
    '--',
  ])('refuses %j', (name) => {
    expect(nameSchema.safeParse(name).success).toBe(false);
  });
});

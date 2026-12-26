import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeedResult } from '../prisma/seed-data';
import { prisma } from '../src/client';
import { resetAndSeed } from './reset';

let s: SeedResult;

beforeEach(async () => {
  s = await resetAndSeed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('emails', () => {
  it('are refused in uppercase by the database itself', async () => {
    await expect(
      prisma.user.create({
        data: { name: 'Rana', email: 'Rana.Two@example.test' },
      }),
    ).rejects.toThrow('users_email_lowercase');
    expect(await prisma.user.count()).toBe(Object.keys(s.users).length);
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeedResult } from '../prisma/seed-data';
import { prisma } from '../src/client';
import {
  ClinicNameTakenError,
  createClinicWithAdmin,
} from '../src/tenancy/clinic-setup';
import { resetAndSeed } from './reset';

let s: SeedResult;

beforeEach(async () => {
  s = await resetAndSeed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const olive = {
  name: 'Olive Clinic',
  adminName: 'Lina',
  adminEmail: 'lina@olive.test',
};

describe('creating a clinic', () => {
  it('creates the account and makes it the only member, as admin', async () => {
    const { clinic, admin } = await createClinicWithAdmin(prisma, olive);

    expect(admin).toMatchObject({ name: 'Lina', email: 'lina@olive.test' });
    const members = await prisma.membership.findMany({
      where: { clinicId: clinic.id },
      select: { userId: true, roles: true },
    });
    expect(members).toEqual([{ userId: admin.id, roles: ['ADMIN'] }]);
  });

  it('reuses an existing account and leaves its other clinics alone', async () => {
    const before = await prisma.membership.findMany({
      where: { userId: s.users.rana },
    });

    const { clinic, admin } = await createClinicWithAdmin(prisma, {
      ...olive,
      adminName: 'Somebody Else',
      adminEmail: 'rana@example.test',
    });

    expect(admin).toMatchObject({ id: s.users.rana, name: 'Rana' });
    const others = await prisma.membership.findMany({
      where: { userId: s.users.rana, clinicId: { not: clinic.id } },
    });
    expect(others).toEqual(before);
  });

  it('refuses a name in use, whatever its capitals, and saves nothing', async () => {
    const attempt = createClinicWithAdmin(prisma, {
      ...olive,
      name: 'CEDAR clinic',
    });

    await expect(attempt).rejects.toThrow(ClinicNameTakenError);
    expect(await prisma.clinic.count()).toBe(2);
    expect(
      await prisma.user.count({ where: { email: olive.adminEmail } }),
    ).toBe(0);
  });
});

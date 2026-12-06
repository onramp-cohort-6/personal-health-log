import {
  BadRequestException,
  ForbiddenException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { findActiveMembership } from '@repo/db';
import { ClinicScopeGuard, type ScopedRequest } from './clinic-scope.guard';
import { CLINIC_HEADER } from './clinic-scope.constants';
import type { PrismaService } from '../database/prisma.service';

jest.mock('@repo/db', () => ({
  ...jest.requireActual<object>('@repo/db'),
  findActiveMembership: jest.fn(),
}));
const lookup = findActiveMembership as jest.MockedFunction<
  typeof findActiveMembership
>;

const CLINIC = '7d0c8a5e-2f43-4b8e-9c1a-3f5d6e7a8b9c';
const membership = {
  membershipId: 'b1e2c3d4-0000-4000-8000-000000000001',
  clinicId: CLINIC,
  roles: ['PATIENT' as const],
};

describe('ClinicScopeGuard', () => {
  const reflector = new Reflector();
  const guard = new ClinicScopeGuard(reflector, {} as PrismaService);

  const contextFor = (request: Partial<ScopedRequest>) =>
    ({
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  const request = (clinicId?: string): Partial<ScopedRequest> =>
    ({
      user: { id: 'user-1' },
      headers: clinicId ? { [CLINIC_HEADER]: clinicId } : {},
    }) as unknown as Partial<ScopedRequest>;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
  });

  it('rejects a missing or malformed clinic header', async () => {
    await expect(guard.canActivate(contextFor(request()))).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      guard.canActivate(contextFor(request('not-a-uuid'))),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a clinic the user is not an active member of', async () => {
    lookup.mockResolvedValue(null);
    await expect(
      guard.canActivate(contextFor(request(CLINIC))),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects a member without a required role', async () => {
    lookup.mockResolvedValue(membership);
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['DOCTOR']);
    await expect(
      guard.canActivate(contextFor(request(CLINIC))),
    ).rejects.toThrow(ForbiddenException);
  });

  it('attaches the scope built from the membership', async () => {
    lookup.mockResolvedValue(membership);
    const req = request(CLINIC);
    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(req.scope).toEqual({
      clinicId: CLINIC,
      membershipId: membership.membershipId,
      roles: ['PATIENT'],
    });
  });
});

import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import { findActiveMembership, type Role, type Scope } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { NoAccessException } from '../common';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard';
import { CLINIC_HEADER, CLINIC_ROLES_KEY } from './clinic-scope.constants';

export interface ScopedRequest extends AuthenticatedRequest {
  scope?: Scope;
}

const clinicIdSchema = z.uuid();

/**
 * Resolves the active clinic for a request: the X-Clinic-Id header, checked
 * against the signed-in user's active membership. The scope is built from the
 * membership, never from client input. Runs after the global AuthGuard.
 */
@Injectable()
export class ClinicScopeGuard implements CanActivate {
  private readonly logger = new Logger(ClinicScopeGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ScopedRequest>();
    const user = request.user;
    if (!user) {
      this.logger.warn('Refused: no signed-in user');
      throw new NoAccessException();
    }

    const parsed = clinicIdSchema.safeParse(request.headers[CLINIC_HEADER]);
    if (!parsed.success) {
      throw new BadRequestException(
        'The X-Clinic-Id header must name a clinic',
      );
    }

    const membership = await findActiveMembership(
      this.prisma,
      user.id,
      parsed.data,
    );
    if (!membership) {
      this.logger.warn('Refused: not an active member of the clinic');
      throw new NoAccessException();
    }

    const required =
      this.reflector.getAllAndOverride<Role[]>(CLINIC_ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    if (
      required.length > 0 &&
      !required.some((role) => membership.roles.includes(role))
    ) {
      this.logger.warn(`Refused: needs the role ${required.join(' or ')}`);
      throw new NoAccessException();
    }

    request.scope = {
      clinicId: membership.clinicId,
      membershipId: membership.membershipId,
      roles: membership.roles,
    };
    return true;
  }
}

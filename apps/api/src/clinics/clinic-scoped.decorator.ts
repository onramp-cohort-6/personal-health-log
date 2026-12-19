import {
  applyDecorators,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Role } from '@repo/db';
import { ClinicScopeGuard } from './clinic-scope.guard';
import { ClinicScopeInterceptor } from './clinic-scope.interceptor';
import { CLINIC_ROLES_KEY } from './clinic-scope.constants';

/**
 * Marks a controller or route as acting in one clinic. The request must send
 * X-Clinic-Id for a clinic the user is an active member of, and the handler
 * runs in that clinic's scope. With roles, the membership must hold one of them.
 *
 * @example
 * @ClinicScoped('DOCTOR')
 * @Get('patients')
 * listPatients() { ... }
 */
export const ClinicScoped = (...roles: Role[]) =>
  applyDecorators(
    SetMetadata(CLINIC_ROLES_KEY, roles),
    UseGuards(ClinicScopeGuard),
    UseInterceptors(ClinicScopeInterceptor),
  );

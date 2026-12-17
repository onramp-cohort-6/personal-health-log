import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  NestInterceptor,
} from '@nestjs/common';
import { enterScope } from '@repo/db';
import type { Observable } from 'rxjs';
import type { ScopedRequest } from './clinic-scope.guard';

/**
 * Runs the route handler inside the clinic scope set by ClinicScopeGuard, so
 * the scoped client filters every query by it. Nest binds the async context
 * when `next.handle()` is called, so calling it inside `enterScope` is enough.
 */
@Injectable()
export class ClinicScopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const scope = context.switchToHttp().getRequest<ScopedRequest>().scope;
    if (!scope) {
      throw new InternalServerErrorException('Clinic scope was not resolved');
    }
    return enterScope(scope, () => next.handle());
  }
}

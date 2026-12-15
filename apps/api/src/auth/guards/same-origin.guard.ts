import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

/**
 * Accepts a request only when its Origin header is the web app (APP_URL).
 * Browsers always send Origin on cross-site POSTs, so a form or script on
 * another site is refused before it can set or clear the session cookie.
 */
@Injectable()
export class SameOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const allowed = new URL(process.env.APP_URL).origin;

    if (request.headers.origin !== allowed) {
      throw new ForbiddenException('Request origin is not allowed');
    }
    return true;
  }
}

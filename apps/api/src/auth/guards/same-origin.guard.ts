import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request } from 'express';
import { NoAccessException } from '../../common';

/**
 * Accepts a request only when its Origin header is the web app (APP_URL).
 * Browsers always send Origin on cross-site POSTs, so a form or script on
 * another site is refused before it can set or clear the session cookie.
 */
@Injectable()
export class SameOriginGuard implements CanActivate {
  private readonly logger = new Logger(SameOriginGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const allowed = new URL(process.env.APP_URL).origin;

    if (request.headers.origin !== allowed) {
      this.logger.warn('Refused: the Origin is not APP_URL');
      throw new NoAccessException();
    }
    return true;
  }
}

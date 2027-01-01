import { ForbiddenException } from '@nestjs/common';

/**
 * The one answer to a request that is not allowed. It never says why: roles
 * and memberships are not for the caller. Log the reason instead.
 */
export class NoAccessException extends ForbiddenException {
  constructor() {
    super('You do not have access to this');
  }
}

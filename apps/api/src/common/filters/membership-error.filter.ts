import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { MembershipError, type MembershipErrorCode } from '@repo/db';

type HttpError = new (message: string) => HttpException;

/** Codes that are not a plain conflict with current data (409). */
const EXCEPTIONS: Partial<Record<MembershipErrorCode, HttpError>> = {
  'bad-link': NotFoundException,
  'wrong-email': ForbiddenException,
};

/**
 * Turns a refused membership change into its HTTP answer, so services do not
 * each have to. The messages are written for the user.
 */
@Catch(MembershipError)
export class MembershipErrorFilter extends BaseExceptionFilter {
  catch(error: MembershipError, host: ArgumentsHost) {
    const Exception = EXCEPTIONS[error.code] ?? ConflictException;
    super.catch(new Exception(error.message), host);
  }
}

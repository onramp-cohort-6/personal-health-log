import { ArgumentsHost, Catch, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@repo/db';

/** Prisma's code for "the row to change or read was not found". */
const RECORD_NOT_FOUND = 'P2025';

/**
 * Answers 404 when a query needed a row and matched none. The scoped client
 * hides rows the caller may not see, so another clinic's row and a missing
 * one look the same. Every other database error stays a plain 500.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaNotFoundFilter extends BaseExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    super.catch(
      error.code === RECORD_NOT_FOUND ? new NotFoundException() : error,
      host,
    );
  }
}

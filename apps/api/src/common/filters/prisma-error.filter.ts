import {
  ArgumentsHost,
  Catch,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@repo/db';

const NOT_FOUND = 'P2025';
const CONFLICT = new Set(['P2002', 'P2003']);
const DRIVER_ERROR = 'P2039';
const OVERLAP = '23P01';

const GONE = 'This no longer exists. Reload the page.';
const CLASH = 'This clashes with something already recorded. Reload the page.';

type DatabaseError =
  | Prisma.PrismaClientKnownRequestError
  | Prisma.PrismaClientUnknownRequestError
  | Prisma.PrismaClientValidationError;

function postgresCode(error: Prisma.PrismaClientKnownRequestError) {
  const meta = error.meta as
    | { code?: string; driverAdapterError?: { cause?: { code?: string } } }
    | undefined;
  return meta?.code ?? meta?.driverAdapterError?.cause?.code;
}

/**
 * Turns known database errors into 404 or 409, with a message for the patient.
 * Logs only the code, table and route: a Prisma message can hold a note.
 */
@Catch(
  Prisma.PrismaClientKnownRequestError,
  Prisma.PrismaClientUnknownRequestError,
  Prisma.PrismaClientValidationError,
)
export class PrismaErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(PrismaErrorFilter.name);

  catch(error: DatabaseError, host: ArgumentsHost) {
    const known =
      error instanceof Prisma.PrismaClientKnownRequestError ? error : null;
    if (known?.code === NOT_FOUND) {
      super.catch(new NotFoundException(GONE), host);
      return;
    }
    if (
      known &&
      (CONFLICT.has(known.code) ||
        (known.code === DRIVER_ERROR && postgresCode(known) === OVERLAP))
    ) {
      super.catch(new ConflictException(CLASH), host);
      return;
    }

    const request = host
      .switchToHttp()
      .getRequest<{ method?: string; url?: string }>();
    this.logger.error({
      code: known?.code ?? error.name,
      table: known?.meta?.modelName,
      // Without the part after "?", which can hold what a person typed
      route: `${request.method ?? ''} ${request.url?.split('?')[0] ?? ''}`,
    });
    // Not `error` itself: Nest logs what it gets here, message included
    super.catch(new InternalServerErrorException(), host);
  }
}

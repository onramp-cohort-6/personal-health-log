import {
  ArgumentsHost,
  Catch,
  ConflictException,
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
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(PrismaErrorFilter.name);

  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    if (error.code === NOT_FOUND) {
      super.catch(new NotFoundException(GONE), host);
      return;
    }
    if (
      CONFLICT.has(error.code) ||
      (error.code === DRIVER_ERROR && postgresCode(error) === OVERLAP)
    ) {
      super.catch(new ConflictException(CLASH), host);
      return;
    }

    const request = host
      .switchToHttp()
      .getRequest<{ method?: string; url?: string }>();
    this.logger.error({
      code: error.code,
      table: error.meta?.modelName,
      route: `${request.method ?? ''} ${request.url ?? ''}`.trim(),
    });
    super.catch(error, host);
  }
}

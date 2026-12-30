import { BadRequestException } from '@nestjs/common';
import { isInTheFuture } from '@repo/time';

const FUTURE = "This time hasn't happened yet.";

/** Prisma `@db.Date` values are UTC midnight of that calendar day. */
export function dateFromDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dayFromDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function refuseFuture(moment: Date, now: Date = new Date()): void {
  if (isInTheFuture(moment, now)) {
    throw new BadRequestException(FUTURE);
  }
}

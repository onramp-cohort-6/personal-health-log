/** Prisma `@db.Date` values are UTC midnight of that calendar day. */
export function dateFromDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dayFromDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

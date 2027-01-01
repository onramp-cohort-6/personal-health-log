import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';

type Schema<Request extends FieldValues> = Parameters<
  typeof zodResolver<FieldValues, unknown, Request>
>[0];

/**
 * Checks a form with the schema of its request, for a form whose fields differ
 * from it, such as an empty note that is sent as null. `toRequest` makes the
 * request from the fields, and `handleSubmit` gets the checked request.
 */
export function requestResolver<
  Fields extends FieldValues,
  Request extends FieldValues,
>(
  schema: Schema<Request>,
  toRequest: (fields: Fields) => FieldValues,
): Resolver<Fields, unknown, Request> {
  const check = zodResolver(schema) as unknown as Resolver<
    FieldValues,
    unknown,
    Request
  >;
  return (fields, context, options) =>
    check(toRequest(fields), context, options as never) as never;
}

/** The first message among the errors of a form, also inside lists. */
export function firstError(errors: FieldErrors): string | null {
  for (const error of Object.values(errors)) {
    if (!error || typeof error !== 'object') continue;
    if (typeof error.message === 'string') return error.message;
    const inside = firstError(error as FieldErrors);
    if (inside) return inside;
  }
  return null;
}

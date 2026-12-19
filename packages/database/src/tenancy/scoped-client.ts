import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { requireScope, ScopeError, type Scope } from './scope';

/**
 * The central filter. Every query on a clinic model gets the active
 * clinicId; Entry queries also get the owner rule:
 *
 *   patient -> only their own entries
 *   doctor  -> entries of patients assigned to them who share, and are not removed
 *   anyone else (admin only) -> nothing
 *
 * Anything not on the operation lists below throws, so a new Prisma
 * operation is never silently unfiltered.
 */

const CLINIC_MODELS = new Set<string>([
  'Membership',
  'CareAssignment',
  'Entry',
]);

const FILTER_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'delete',
  'deleteMany',
]);
const CREATE_OPS = new Set(['create', 'createMany', 'createManyAndReturn']);
const ENTRY_WRITE_OPS = new Set([
  'update',
  'updateMany',
  'delete',
  'deleteMany',
  'upsert',
]);

/** Matches no row: used when the caller has no right to any entry. */
const NOTHING: Prisma.EntryWhereInput = { id: { in: [] } };

function entryOwnerFilter(
  scope: Scope,
  operation: string,
): Prisma.EntryWhereInput {
  if (scope.roles.includes('PATIENT')) {
    return { patientId: scope.membershipId };
  }
  // Doctors and admins never write entries.
  if (ENTRY_WRITE_OPS.has(operation)) return NOTHING;
  if (scope.roles.includes('DOCTOR')) {
    return {
      patient: {
        removedAt: null,
        patientAssignments: {
          some: { doctorId: scope.membershipId, sharesEntries: true },
        },
      },
    };
  }
  return NOTHING;
}

function scopeFilter(
  model: string,
  operation: string,
  scope: Scope,
): Record<string, unknown> {
  const base = { clinicId: scope.clinicId };
  return model === 'Entry'
    ? { AND: [base, entryOwnerFilter(scope, operation)] }
    : base;
}

/** Set clinicId (and patientId for entries) on a new row; refuse conflicting values. */
function scopeData(model: string, data: Record<string, unknown>, scope: Scope) {
  if (data.clinicId !== undefined && data.clinicId !== scope.clinicId) {
    throw new ScopeError(
      `${model}: clinicId does not match the active clinic.`,
    );
  }
  const scoped: Record<string, unknown> = { ...data, clinicId: scope.clinicId };
  if (model === 'Entry') {
    if (!scope.roles.includes('PATIENT')) {
      throw new ScopeError('Only patients can create entries.');
    }
    if (data.patientId !== undefined && data.patientId !== scope.membershipId) {
      throw new ScopeError('Entry: patientId must be the acting patient.');
    }
    scoped.patientId = scope.membershipId;
  }
  return scoped;
}

function withWhere(args: any, filter: Record<string, unknown>) {
  return {
    ...args,
    where: args?.where ? { AND: [args.where, filter] } : filter,
  };
}

/** For unique operations the unique field must stay at the top level of `where`. */
function withUniqueWhere(args: any, filter: Record<string, unknown>) {
  return { ...args, where: { ...args.where, AND: [filter] } };
}

const UNIQUE_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'update',
  'delete',
  'upsert',
]);

/**
 * Wrap a plain client in the clinic filter. The API builds one from its
 * PrismaService; the tests build one from `prisma`.
 */
export function scopedClient(base: PrismaClient) {
  return base.$extends({
    name: 'clinic-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!CLINIC_MODELS.has(model)) return query(args);

          const scope = requireScope();
          const filter = scopeFilter(model, operation, scope);
          const a = args as any;

          if (FILTER_OPS.has(operation)) {
            return query(
              UNIQUE_OPS.has(operation)
                ? withUniqueWhere(a, filter)
                : withWhere(a, filter),
            );
          }
          if (CREATE_OPS.has(operation)) {
            const data = Array.isArray(a.data)
              ? a.data.map((d: Record<string, unknown>) =>
                  scopeData(model, d, scope),
                )
              : scopeData(model, a.data, scope);
            return query({ ...a, data });
          }
          if (operation === 'upsert') {
            return query({
              ...withUniqueWhere(a, filter),
              create: scopeData(model, a.create, scope),
            });
          }
          throw new ScopeError(
            `${model}.${operation} is not allowed on the scoped client.`,
          );
        },
      },
    },
  });
}

export type ScopedClient = ReturnType<typeof scopedClient>;

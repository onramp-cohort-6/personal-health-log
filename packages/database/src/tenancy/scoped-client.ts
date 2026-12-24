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
const WRITE_OPS = new Set([
  'update',
  'updateMany',
  'delete',
  'deleteMany',
  'upsert',
]);
const DELETE_OPS = new Set(['delete', 'deleteMany']);

/** Fields an update may never change: they decide a row's clinic and owner. */
const PROTECTED_FIELDS: Record<string, string[]> = {
  Membership: ['clinicId', 'clinic', 'userId', 'user'],
  CareAssignment: [
    'clinicId',
    'clinic',
    'doctorId',
    'doctor',
    'patientId',
    'patient',
  ],
  Entry: ['clinicId', 'clinic', 'patientId', 'patient'],
};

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
  if (WRITE_OPS.has(operation)) return NOTHING;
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

function careAssignmentWriteFilter(
  scope: Scope,
  operation: string,
): Prisma.CareAssignmentWhereInput {
  // Ending an assignment is the clinic's decision: admins only.
  if (DELETE_OPS.has(operation)) {
    return scope.roles.includes('ADMIN') ? {} : { id: { in: [] } };
  }
  // Updates change sharesEntries, which is the patient's consent: that patient only.
  return scope.roles.includes('PATIENT')
    ? { patientId: scope.membershipId }
    : { id: { in: [] } };
}

function membershipFilter(scope: Scope): Prisma.MembershipWhereInput {
  if (scope.roles.includes('ADMIN')) return {};
  const allowed: Prisma.MembershipWhereInput[] = [{ id: scope.membershipId }];
  if (scope.roles.includes('PATIENT')) {
    // A patient sees their own doctors, to know who they can share with.
    allowed.push({
      doctorAssignments: { some: { patientId: scope.membershipId } },
    });
  }
  if (scope.roles.includes('DOCTOR')) {
    // A doctor sees their assigned patients, except removed ones.
    allowed.push({
      removedAt: null,
      patientAssignments: { some: { doctorId: scope.membershipId } },
    });
  }
  return { OR: allowed };
}

function careAssignmentFilter(scope: Scope): Prisma.CareAssignmentWhereInput {
  if (scope.roles.includes('ADMIN')) return {};
  const allowed: Prisma.CareAssignmentWhereInput[] = [];
  if (scope.roles.includes('PATIENT'))
    allowed.push({ patientId: scope.membershipId });
  if (scope.roles.includes('DOCTOR')) {
    allowed.push({
      doctorId: scope.membershipId,
      // Hides assignments of removed patients, matching membershipFilter.
      // Remove this line if doctors should still see removed patients.
      patient: { removedAt: null },
    });
  }
  return allowed.length ? { OR: allowed } : { id: { in: [] } };
}

/**
 * The rule for one query. Every model in CLINIC_MODELS needs a branch here:
 * one without a rule is refused, so a new table is never readable by default.
 */
export function scopeFilter(
  model: string,
  operation: string,
  scope: Scope,
): Record<string, unknown> {
  const base = { clinicId: scope.clinicId };
  if (model === 'Entry') {
    return { AND: [base, entryOwnerFilter(scope, operation)] };
  }
  if (model === 'CareAssignment' && WRITE_OPS.has(operation)) {
    return { AND: [base, careAssignmentWriteFilter(scope, operation)] };
  }
  // Adding, changing and removing members is the clinic's decision: admins only.
  if (model === 'Membership' && WRITE_OPS.has(operation)) {
    return {
      AND: [base, scope.roles.includes('ADMIN') ? {} : { id: { in: [] } }],
    };
  }
  // Reads: each role sees only the members and assignments it needs.
  if (model === 'Membership') {
    return { AND: [base, membershipFilter(scope)] };
  }
  if (model === 'CareAssignment') {
    return { AND: [base, careAssignmentFilter(scope)] };
  }
  throw new ScopeError(
    `${model} has no access rule: add one to scopeFilter in scoped-client.ts.`,
  );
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
  if (model === 'CareAssignment') {
    if (!scope.roles.includes('ADMIN')) {
      throw new ScopeError('Only clinic admins create care assignments.');
    }
    if (data.sharesEntries === true) {
      throw new ScopeError(
        'A new assignment starts unshared: only the patient turns sharing on.',
      );
    }
  }
  if (model === 'Membership' && !scope.roles.includes('ADMIN')) {
    throw new ScopeError('Only clinic admins add members.');
  }
  return scoped;
}

function checkUpdateData(model: string, data: unknown) {
  if (!data || typeof data !== 'object') return;
  for (const field of PROTECTED_FIELDS[model] ?? []) {
    if (field in data) {
      throw new ScopeError(`${model}.${field} cannot be changed.`);
    }
  }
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
 * Relations that lead to rows the caller may not be allowed to see. Prisma
 * does not filter nested relations, so these rows are only reachable through
 * their own model (db.entry, db.membership, db.careAssignment), where the
 * rules apply. Sessions and sign-in links are never reachable.
 */
const GUARDED_RELATIONS = new Set([
  'entries',
  'memberships',
  'careAssignments',
  'doctorAssignments',
  'patientAssignments',
  'sessions',
  'magicLinks',
]);

/**
 * The first guarded relation a query names anywhere (include, select, where,
 * orderBy, data, _count), or undefined.
 */
function guardedRelationIn(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = guardedRelationIn(item);
      if (found) return found;
    }
    return undefined;
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) {
    return undefined;
  }
  for (const [key, item] of Object.entries(value)) {
    if (GUARDED_RELATIONS.has(key)) return key;
    const found = guardedRelationIn(item);
    if (found) return found;
  }
  return undefined;
}

const READ_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);

/** Raw SQL cannot be filtered by clinic, so the scoped client refuses it. */
function refuseRaw(): never {
  throw new ScopeError(
    'Raw SQL is not allowed on the scoped client: it would skip the clinic filter.',
  );
}

/**
 * Wrap a plain client in the clinic filter. The API builds one from its
 * PrismaService; the tests build one from `prisma`.
 */
export function scopedClient(base: PrismaClient) {
  return base.$extends({
    name: 'clinic-scope',
    query: {
      $queryRaw: refuseRaw,
      $queryRawUnsafe: refuseRaw,
      $executeRaw: refuseRaw,
      $executeRawUnsafe: refuseRaw,
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const relation = guardedRelationIn(args);
          if (relation) {
            throw new ScopeError(
              `${model}.${operation}: read ${relation} through its own model, not through a relation.`,
            );
          }

          if (model === 'Clinic') {
            // Only the active clinic, and only reads.
            if (!READ_OPS.has(operation)) {
              throw new ScopeError(
                `Clinic.${operation} is not allowed on the scoped client.`,
              );
            }
            const { clinicId } = requireScope();
            const a = args as any;
            return query(
              UNIQUE_OPS.has(operation)
                ? withUniqueWhere(a, { id: clinicId })
                : withWhere(a, { id: clinicId }),
            );
          }

          // User, Session and MagicLink belong to no clinic: the API reads
          // them through the plain client, never through this one.
          if (!CLINIC_MODELS.has(model)) {
            throw new ScopeError(
              `${model}.${operation}: use the plain client for ${model}, not the scoped client.`,
            );
          }

          const scope = requireScope();
          const filter = scopeFilter(model, operation, scope);
          const a = args as any;

          if (operation === 'update' || operation === 'updateMany') {
            checkUpdateData(model, a.data);
          }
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
            checkUpdateData(model, a.update);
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

import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { requireScope, ScopeError, type Scope } from './scope';

/**
 * The central filter. Every query on a clinic model gets the active
 * clinicId. The diary (entries, symptoms, medications, doses, sleep) also gets
 * the owner rule: patients reach only their own rows, and doctors and admins
 * reach none. Everyone can read the symptom library.
 *
 * Anything not on the operation lists below throws, so a new Prisma
 * operation is never silently unfiltered.
 */

const CLINIC_MODELS = new Set<string>([
  'Membership',
  'CareAssignment',
  'Entry',
  'Symptom',
  'EntrySymptom',
  'Medication',
  'Dose',
  'SleepRecord',
  'Invitation',
  'ActivityEvent',
]);

/** Models whose rows belong to one patient: only that patient writes them. */
const PATIENT_MODELS = new Set<string>([
  'Entry',
  'Symptom',
  'EntrySymptom',
  'Medication',
  'Dose',
  'SleepRecord',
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

/**
 * Fields an update may never change: they decide a row's clinic and owner, or
 * which row it hangs off.
 */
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
  Symptom: ['clinicId', 'clinic', 'patientId', 'patient'],
  EntrySymptom: [
    'clinicId',
    'patientId',
    'entryId',
    'entry',
    'symptomId',
    'symptom',
  ],
  Medication: [
    'clinicId',
    'clinic',
    'patientId',
    'patient',
    'replacesId',
    'replaces',
  ],
  Dose: ['clinicId', 'patientId', 'medicationId', 'medication'],
  SleepRecord: ['clinicId', 'clinic', 'patientId', 'patient'],
  // The email decides who may accept, so it is as fixed as the clinic
  Invitation: ['clinicId', 'clinic', 'email'],
  ActivityEvent: ['clinicId', 'clinic', 'actorId', 'actor'],
};

/** Matches no row: used when the caller has no right to any of them. */
const NOTHING = { id: { in: [] as string[] } };

/** The patient's own rows, and nothing for anyone else. */
function patientOnlyFilter(scope: Scope) {
  return scope.roles.includes('PATIENT')
    ? { patientId: scope.membershipId }
    : NOTHING;
}

/**
 * Reads also cover the library, which belongs to no clinic. That is why this
 * rule sets clinicId itself instead of using the one added to every model.
 */
function symptomFilter(
  scope: Scope,
  operation: string,
): Prisma.SymptomWhereInput {
  const own = { AND: [{ clinicId: scope.clinicId }, patientOnlyFilter(scope)] };
  if (WRITE_OPS.has(operation)) return own;
  return { OR: [{ clinicId: null, patientId: null }, own] };
}

function careAssignmentWriteFilter(
  scope: Scope,
  operation: string,
): Prisma.CareAssignmentWhereInput {
  // Ending an assignment is the clinic's decision: admins only.
  if (DELETE_OPS.has(operation)) {
    return scope.roles.includes('ADMIN') ? {} : NOTHING;
  }
  // Nothing on an assignment can change: end it and create another.
  return NOTHING;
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
  if (model === 'Symptom') {
    return symptomFilter(scope, operation) as Record<string, unknown>;
  }
  if (PATIENT_MODELS.has(model)) {
    return { AND: [base, patientOnlyFilter(scope)] };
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
  // Invitations hold emails of people outside the clinic: admins only.
  if (model === 'Invitation') {
    return {
      AND: [base, scope.roles.includes('ADMIN') ? {} : { id: { in: [] } }],
    };
  }
  // The record of what happened: admins read it, and nobody changes it.
  if (model === 'ActivityEvent') {
    const canRead = scope.roles.includes('ADMIN') && !WRITE_OPS.has(operation);
    return { AND: [base, canRead ? {} : NOTHING] };
  }
  throw new ScopeError(
    `${model} has no access rule: add one to scopeFilter in scoped-client.ts.`,
  );
}

/** Set clinicId (and patientId for a patient's rows) on a new row; refuse conflicting values. */
function scopeData(model: string, data: Record<string, unknown>, scope: Scope) {
  if (data.clinicId !== undefined && data.clinicId !== scope.clinicId) {
    throw new ScopeError(
      `${model}: clinicId does not match the active clinic.`,
    );
  }
  const scoped: Record<string, unknown> = { ...data, clinicId: scope.clinicId };
  if (PATIENT_MODELS.has(model)) {
    if (!scope.roles.includes('PATIENT')) {
      throw new ScopeError(`${model}: only patients can create one.`);
    }
    if (data.patientId !== undefined && data.patientId !== scope.membershipId) {
      throw new ScopeError(`${model}: patientId must be the acting patient.`);
    }
    scoped.patientId = scope.membershipId;
  }
  if (model === 'CareAssignment') {
    if (!scope.roles.includes('ADMIN')) {
      throw new ScopeError('Only clinic admins create care assignments.');
    }
  }
  if (model === 'Membership' && !scope.roles.includes('ADMIN')) {
    throw new ScopeError('Only clinic admins add members.');
  }
  if (model === 'Invitation' && !scope.roles.includes('ADMIN')) {
    throw new ScopeError('Only clinic admins invite people.');
  }
  if (model === 'ActivityEvent') {
    if (!scope.roles.includes('ADMIN')) {
      throw new ScopeError('Only clinic admins record what they did.');
    }
    if (data.actorId !== undefined && data.actorId !== scope.membershipId) {
      throw new ScopeError(`${model}: actorId must be the acting admin.`);
    }
    scoped.actorId = scope.membershipId;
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
 *
 * replacedBy leads to a single row, but naming it when creating a medication
 * could attach, and so take over, another patient's medication.
 */
const GUARDED_RELATIONS = new Set([
  'entries',
  'memberships',
  'careAssignments',
  'doctorAssignments',
  'patientAssignments',
  'symptom',
  'symptoms',
  'customSymptoms',
  'medications',
  'replacedBy',
  'doses',
  'sleepRecords',
  'sessions',
  'magicLinks',
  'invitations',
  'sentInvitations',
  'activityEvents',
  'doctorActivity',
  'patientActivity',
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

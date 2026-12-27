export { prisma } from './client';
export { PrismaPg } from '@prisma/adapter-pg';
export * from './generated/prisma/client';
export { scopedClient, type ScopedClient } from './tenancy/scoped-client';
export {
  runWithScope,
  enterScope,
  requireScope,
  ScopeError,
  type Scope,
} from './tenancy/scope';
export {
  findActiveMembership,
  listActiveMemberships,
  type ActiveMembership,
} from './tenancy/auth-lookups';
export {
  ClinicNameTakenError,
  createClinicWithAdmin,
} from './tenancy/clinic-setup';
export {
  acceptInvitation,
  previewInvitation,
} from './tenancy/accept-invitation';
export {
  MembershipError,
  type MembershipErrorCode,
} from './tenancy/membership-error';

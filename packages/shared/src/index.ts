export { db, type ScopedClient } from "./db/scoped-client.js";
export { runWithScope, requireScope, ScopeError, type Scope } from "./db/scope.js";
export { findActiveMembership, listActiveMemberships, type ActiveMembership } from "./db/auth-lookups.js";
export { hashPassword, verifyPassword } from "./auth/password.js";
export type { Role } from "@prisma/client";

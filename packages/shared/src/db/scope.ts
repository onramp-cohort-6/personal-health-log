import { AsyncLocalStorage } from "node:async_hooks";
import type { Role } from "@prisma/client";

/**
 * Who is acting, and in which clinic. Built by the API's clinic-resolution
 * middleware from the membership, never from client input.
 */
export interface Scope {
  clinicId: string;
  membershipId: string;
  roles: Role[];
}

const storage = new AsyncLocalStorage<Scope>();

/**
 * Run `fn` with `scope` as the current request scope.
 *
 * `fn` is awaited inside the scope on purpose: Prisma queries are lazy and
 * only run when awaited. Returning an un-awaited query from a plain
 * `storage.run` would execute it after the scope has ended.
 */
export function runWithScope<T>(scope: Scope, fn: () => T | Promise<T>): Promise<T> {
  return storage.run(scope, async () => await fn());
}

/** The current scope, or throw: clinic data is never read without one. */
export function requireScope(): Scope {
  const scope = storage.getStore();
  if (!scope) {
    throw new ScopeError("No request scope: clinic data cannot be queried outside runWithScope().");
  }
  return scope;
}

export class ScopeError extends Error {
  override name = "ScopeError";
}

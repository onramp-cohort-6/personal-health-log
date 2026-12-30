# AGENTS.md

Instructions for AI coding assistants (Claude Code, Cursor, Codex, Aider, etc.) working in this repo. Read this file before writing code.

## What this repo is

Personal Health Log: a multi-tenant health diary. Each clinic is a tenant. Patients keep a diary that only they can read. Doctors see only the reports a patient shares with them (not built yet). Nothing crosses between clinics. Built on the bootcamp starter (Turborepo, NestJS, Next.js, Prisma); the schema design is in `docs/schema.md` and the diagram in `docs/schema-erd.md`.

## Stack

- **`apps/api`** — NestJS 11 on port 3001
- **`apps/web`** — Next.js 16 (App Router) + React 19 + Tailwind v4 + shadcn/ui on port 3000
- **`packages/database`** — Prisma 7 + PostgreSQL 18 (pgvector image), exported as `@repo/db`. Also holds the clinic scope (`src/tenancy/`) and the isolation tests
- **`packages/contracts`** — Zod schemas shared by api + web, exported as `@repo/contracts`
- **`packages/time`** — local date, time and zone conversion for the diary, exported as `@repo/time`
- **Docker services** — Postgres :5433 (databases `phl` and `phl_test`), Redis :6380, Mailpit :8025

## Dev workflow

```bash
npm run setup        # first run: .env files, install, docker services, migrate, seed (safe to re-run)
npm run dev          # web :3000, api :3001, mailpit :8025
```

## Conventions (read before editing)

### Shared contracts — the most important rule

Every request/response shape on the wire is a Zod schema in `packages/contracts/src/<resource>/`. Both the API and the web app import from `@repo/contracts`.

**Never** define a DTO inline in `apps/api` or a request/response type in `apps/web`. If it's on the wire, it lives in contracts. This is the single most-violated rule and the source of most type-drift bugs.

After changing contracts, run `npx tsc -p packages/contracts` to rebuild before downstream type-checking.

### Clinics, memberships and roles — the second most important rule

A `User` has no role and no clinic. A `Membership` links a user to one clinic and holds their roles there (`PATIENT`, `DOCTOR`, `ADMIN`; several allowed). The same person can be a doctor at one clinic and a patient at another.

Clinic isolation is enforced in **one place**, the scoped client (`packages/database/src/tenancy/scoped-client.ts`):

- It adds the active `clinicId` to queries on every clinic model, and the owner rule to the diary (`Entry`, `Symptom`, `EntrySymptom`, `Medication`, `Dose`, `SleepRecord`): patients reach only their own rows, doctors and admins none. Everyone can read the symptom library.
- The active clinic comes from `runWithScope` / `enterScope`. Queries on clinic models without a scope throw `ScopeError`. Operations the filter does not know throw.
- **Feature code reads and writes clinic data only through the scoped client.** Never query a clinic model on `PrismaService` / `prisma` directly. The exceptions are the functions in `packages/database/src/tenancy/` that run before a clinic is known, the seed and test helpers.
- **Relations to diary rows, memberships, assignments, sessions and sign-in links are refused** anywhere in a query on the scoped client. Query the model itself, for example `db.entry`.
- **Raw SQL is refused on the scoped client**, because it would skip the clinic filter.
- A new clinic-owned model needs a `clinicId`, an entry in `CLINIC_MODELS`, its own rule in `scopeFilter` (a model without one is refused), its owner fields in `PROTECTED_FIELDS`, any list relation to it in `GUARDED_RELATIONS`, and an isolation test.

### NestJS (`apps/api`)

- One folder per feature: `src/<feature>/<feature>.{controller,service,module}.ts`. Register the module in `app.module.ts`.
- Validate every request body / query with `ZodValidationPipe` from `src/common/pipes/`. Schemas come from `@repo/contracts`. Pass it to the parameter (`@Body(new ZodValidationPipe(schema))`), not `@UsePipes`, which would also run it on `@CurrentUser()` and route params.
- Database access: clinic data through the scoped client (`@Inject(SCOPED_DB) private readonly db: ScopedClient`, from `src/database/scoped-db.ts`); users, sessions and pre-clinic lookups through `PrismaService`. Never `new PrismaClient()` outside `packages/database`.
- Routes are protected by default (global `AuthGuard`). Use `@Public()` to opt out and `@CurrentUser()` to get the calling user.
- Routes that act in a clinic use `@ClinicScoped()` (from `src/clinics/`), optionally with roles: `@ClinicScoped('DOCTOR')`. The client sends `X-Clinic-Id`; the guard checks it against the user's active membership (400 if missing, 403 if not a member or lacking the role) and the handler runs in that clinic's scope. See `src/entries/` for the pattern.
- Cookie-based sessions (`phl_session`, `HttpOnly`, 7-day TTL). Magic-link auth only — no passwords.
- Async work goes through BullMQ. See `src/mail/` for the canonical pattern: constants → module → service → processor.
- Errors: throw NestJS exceptions (`NotFoundException`, `UnauthorizedException`, `BadRequestException`). Don't return error envelopes. For a 403, log the reason and throw `NoAccessException` (from `src/common/`), which never tells the caller why.
- Environment variables are validated at startup in `src/config/env.ts`. Add new ones there, in `env.d.ts`, in `.env.example`, and in `turbo.json`.
- Tests: `*.spec.ts` next to the code (mock `PrismaService`), `test/*.int-spec.ts` for integration tests over HTTP. They run against their own database (`phl_api_test`, re-seeded per run) and Redis database number, never against dev data. CI runs both.
- Browser tests (e2e): `test/*.e2e-spec.ts`, with Playwright, run by `npm run test:e2e`. They start the real web app and API on the API's test database. Keep them to whole journeys, such as inviting someone who then joins; test the rules themselves in the integration tests.
- Logging: every service uses NestJS's `Logger` (`private readonly logger = new Logger(MyService.name)`). **Never `console.log` in `apps/api/src/`.** `console.*` is fine in the seed script (`packages/database/prisma/seed.ts`) because it's a one-shot script, not the running server.

### Next.js (`apps/web`)

- Default to server components. Add `'use client'` only when you need state, effects, hooks, or browser APIs.
- Protected routes go under `app/(authenticated)/`. The `proxy.ts` middleware short-circuits unauthed access.
- Data fetching = SWR hooks under `hooks/`, one per resource. Type with `@repo/contracts` types. See `hooks/use-clinics.ts` for the pattern. Clinic-scoped requests send the `X-Clinic-Id` header.
- API calls go through `lib/api.ts`. Errors become `ApiError` instances — catch in submit handlers and toast.
- Forms = `react-hook-form` + `zodResolver(<schema from contracts>)`. See `app/login/page.tsx`. When the fields differ from the request, such as an empty note that is sent as null, use `requestResolver` from `lib/request-form.ts`, which does the same after turning the fields into the request. See `components/diary/entry-form.tsx`.
- Tests: `*.test.tsx` in `apps/web/test/`, with Vitest and React Testing Library. Render through `renderPage` from `test/render.tsx`, which fakes the API at `fetch`, so the real hooks run. Every screen needs its loading, empty, error and wrong-role states covered.
- UI primitives live in `components/ui/` and come from shadcn. **Don't hand-edit them.** Use `npx shadcn@latest add <component>` or the shadcn MCP server (configured in `.mcp.json`).
- The primitives are built on Base UI (shadcn style `base-nova`), not Radix. To make one element look like another, use `render={<Button />}`, not `asChild`. A link that looks like a button stays a link: `<Link className={buttonVariants()}>`.
- Tailwind v4. Use the design tokens (`primary-base`, `primary-100`, `gray-*`, `error`) defined in `globals.css`.
- Error / loading UX: `app/loading.tsx`, `app/error.tsx`, `app/not-found.tsx` provide global defaults. Add route-scoped versions under any segment (e.g., `app/(authenticated)/projects/error.tsx`) when a specific area needs different treatment.
- Don't leave `console.log` in committed code. Use `console.error` for unexpected failures you want surfaced (the `app/error.tsx` boundary already does this); for everything else, surface to the user via `toast`.

### Prisma (`packages/database`)

- Code uses TypeScript names (`Membership`, `clinicId`); the database uses Postgres names (`memberships`, `clinic_id`). Every model needs `@@map("plural_snake_case")` and every multi-word field `@map("snake_case")`.
- UUID primary keys generated by the database (`@default(dbgenerated("gen_random_uuid()")) @db.Uuid`); timestamps are `@db.Timestamptz(3)`.
- Fields that name a person in a role (`patientId`, `doctorId`) point to `Membership.id`, never `User.id`. Only `Membership.userId` points to `User`.
- Rows that link two memberships use composite foreign keys on `(clinicId, id)`, so the database itself refuses a link across clinics.
- A schema change updates `docs/schema.md` and `docs/schema-erd.md` in the same pull request.
- Index every FK with `@@index([fkField])`, unless the field is already `@unique` or leads a composite index.
- Edit the schema, then run `npm run db:migrate -- --name <change>` (also regenerates the client). Add SQL by hand only for what Prisma cannot express, such as a `CHECK`: create the migration with `--create-only`, add the SQL, then apply it. Never edit a merged migration; CI refuses it.
- Migrations and `prisma generate` are interactive — when scripting, always pass `--name <name>` explicitly to avoid hangs.
- Isolation tests: `packages/database/test/isolation.test.ts`, run by `npm run test:int` against `phl_test` (wiped and re-seeded per test; migrations applied automatically). Every access rule needs one.

### Contracts (`packages/contracts`)

- One schema per file. Filename matches purpose: `<resource>-create.request.ts`, `<resource>-list.response.ts`, `<resource>.response.ts`.
- Export both the schema and the inferred type:
  ```ts
  export const fooSchema = z.object({ ... });
  export type Foo = z.infer<typeof fooSchema>;
  ```
- Update both the folder `index.ts` and `packages/contracts/src/index.ts` after adding a file.
- No business logic (`.refine()` with DB lookups, etc.) — shape only.

## Quality gates

There are **no local git hooks**. CI runs on every PR (`.github/workflows/ci.yml`):

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:int     # needs npm run services:init
npm run test:e2e     # needs the services, a one-time `npx playwright install chromium`, and ports 3000 and 3001 free
```

Run those commands locally before pushing if you want a pre-flight check.

## Things NOT to do

- Don't commit `.env` files.
- Don't add Husky / lint-staged / pre-commit hooks. Quality gates live in CI.
- Don't define DTOs in `apps/api` or `apps/web` — put them in `packages/contracts`.
- Don't access Prisma directly from controllers — go through a service that uses `PrismaService`.
- Don't query clinic models outside the scoped client.
- Don't hand-edit files under `apps/web/components/ui/`.
- Don't edit a migration that is already merged.
- Don't run `prisma migrate dev` without `--name` in scripts — it prompts and will hang.

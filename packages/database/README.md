# @repo/db

Prisma schema, generated client, migrations, seed, the clinic scope and the isolation tests. Backed by PostgreSQL 18 with pgvector available.

## Usage

```typescript
import { prisma } from '@repo/db';
import type { User, Clinic } from '@repo/db';
import { scopedClient, runWithScope } from '@repo/db'; // clinic isolation
```

## Commands

Run these from the repo root:

```bash
npm run db:migrate -- --name <change>  # Create + apply a new migration, regenerate the client
npm run db:deploy                      # Apply pending migrations only
npm run db:seed                        # Seed demo clinics and people (skips if clinics exist)
npm run db:reset                       # Drop, recreate, re-migrate, re-seed (destructive)
npm run db:generate                    # Regenerate Prisma client
```

## Schema

[`prisma/schema.prisma`](./prisma/schema.prisma) holds the schema (design: [`docs/schema.md`](../../docs/schema.md)):

- **Identity and clinics:** `User`, `Clinic`, `Membership` (a user's roles at one clinic)
- **Clinic data:** `CareAssignment` (doctor ↔ patient), `Entry` (diary entries)
- **The rest of the diary:** `Symptom`, `EntrySymptom`, `Medication`, `Dose`, `SleepRecord`
- **Sign-in:** `Session`, `MagicLink`

## Clinic scope

[`src/tenancy/`](./src/tenancy/) is the central filter. `scopedClient(prisma)` wraps a client so every query is limited to the clinic set by `runWithScope` / `enterScope` and to what the caller's role allows (rules: [`docs/schema.md`](../../docs/schema.md#who-can-see-what)). Query each clinic model directly, not through `include` or a nested `select` on another model. `auth-lookups.ts`, `clinic-setup.ts` and `accept-invitation.ts` hold the functions that run before a clinic is known, and `membership-changes.ts` those that lock a clinic while its members change.

## Tests

`npm run test:int` (from the repo root, services running) runs the tests in [`test/`](./test) against `phl_test`: it applies migrations, and wipes and re-seeds before each test. [`isolation.test.ts`](./test/isolation.test.ts) proves the isolation rules and [`diary.test.ts`](./test/diary.test.ts) the diary's database rules.

`npm run db:check-migrations --workspace=@repo/db` fails when `schema.prisma` has a change without a migration. Apply your migrations first.

## Conventions

See [`../../AGENTS.md`](../../AGENTS.md) for the full set. Highlights:

- `@@map` / `@map` to snake_case tables and columns.
- Database-generated UUID primary keys, `timestamptz` timestamps.
- Role fields (`patientId`, `doctorId`) point to `Membership.id`; composite foreign keys on `(clinicId, id)` keep links inside one clinic.
- Add SQL by hand only for what Prisma cannot express, using `--create-only`. Never edit a merged migration.

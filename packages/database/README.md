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
- **Clinic data:** `CareAssignment` (doctor ↔ patient, with the patient's share switch), `Entry` (diary entries)
- **Sign-in:** `Session`, `MagicLink`

## Clinic scope

[`src/tenancy/`](./src/tenancy/) is the central filter. `scopedClient(prisma)` wraps a client so every query is limited to the clinic set by `runWithScope` / `enterScope` and to what the caller's role allows (rules: [`docs/schema.md`](../../docs/schema.md#who-can-see-what)). Query each clinic model directly, not through `include` or a nested `select` on another model. `auth-lookups.ts` holds the lookups that run before a clinic is known.

## Tests

`npm run test:e2e` (from the repo root, services running) runs [`test/isolation.test.ts`](./test/isolation.test.ts) against `phl_test`: it applies migrations, wipes and re-seeds before each test, and proves the isolation rules.

## Conventions

See [`../../AGENTS.md`](../../AGENTS.md) for the full set. Highlights:

- `@@map` / `@map` to snake_case tables and columns.
- Database-generated UUID primary keys, `timestamptz` timestamps.
- Role fields (`patientId`, `doctorId`) point to `Membership.id`; composite foreign keys on `(clinicId, id)` keep links inside one clinic.
- Never hand-edit migration SQL.

# Personal Health Log

Onramp Cohort 6 — Group 8

## Team
- Fakhreddine Abi Hamda
- Mohamad Hassan Ismail
- Sam Abousaid

## About

A multi-tenant health diary for the OnRamp AI-enhanced software engineering course. Each clinic is a tenant. Patients log entries; doctors read them only when assigned to the patient **and** the patient shares; nothing crosses between clinics.

This is the bare-bones first version: the core schema, the central clinic filter, and tests that prove the isolation rules against a real database. The design is in [`docs/core-schema-v3.md`](docs/core-schema-v3.md) and the diagram in [`docs/core-schema-erd.md`](docs/core-schema-erd.md).

## Layout

```
packages/
  shared/    Prisma schema, migrations, seed, scoped client, isolation tests
  api/       Express API (stub: GET /health)
  workers/   Background jobs (stub)
  web/       React + Vite app (stub page)
docs/        Design brief and ERD
```

## Setup

Requires Node 20+ and Docker.

```bash
npm install                                   # also generates the Prisma client
cp .env.example .env
cp .env.example packages/shared/.env
docker compose up -d                          # Postgres (with pgvector) and Redis
npm run db:migrate                            # apply migrations to the dev database
npm run db:seed                               # two clinics and the demo people
npm test                                      # isolation tests (use the phl_test database)
```

The test database `phl_test` is created when the Postgres container is first created. If you created the container before pulling this repo, run `docker compose down -v` and `docker compose up -d` again.

Apply migrations to the test database once, and after each schema change:

```bash
DATABASE_URL="postgresql://phl:phl@localhost:5432/phl_test?schema=public" npm run db:deploy -w @phl/shared
```

Seeded accounts all use the password `password123`:

| Person | Cedar Clinic | Harbour Clinic |
| --- | --- | --- |
| Dr Haddad | DOCTOR, ADMIN | |
| Dr Saab | DOCTOR | DOCTOR |
| Nour | | ADMIN |
| Rana | PATIENT | |
| Karim | | PATIENT |
| Maya *(tests)* | PATIENT | PATIENT |

## How clinic isolation works

1. A request names its clinic (the `X-Clinic-Id` header, once the API exists).
2. `findActiveMembership(userId, clinicId)` loads the membership. No membership, or a removed one, means 403.
3. The request runs inside `runWithScope({ clinicId, membershipId, roles }, ...)`.
4. Feature code uses the scoped client `db`. It adds the clinic to every query on `Membership`, `CareAssignment` and `Entry`, and the owner rule to `Entry`:
   - patient: own entries only
   - doctor: entries of assigned patients who share, and are not removed; never writes
   - admin only: no entries
5. Queries without a scope throw. Operations the filter does not know throw.

`basePrisma` (the unfiltered client) is for `auth-lookups.ts`, the seed and test helpers only.

**Conventions**

- Fields that name a person in a role (`patientId`, `doctorId`) point to `Membership.id`, never `User.id`.
- The tenant column is `clinicId`.
- Migrations are created with `npm run db:migrate` and never edited after merge.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start all packages in watch mode |
| `npm test` | Run the tests |
| `npm run typecheck` | Type-check every package |
| `npm run db:migrate` | Create/apply migrations (dev database) |
| `npm run db:seed` | Seed demo data (skips if clinics exist) |
| `npm run db:reset` | Drop, re-migrate and re-seed the dev database |

## Branching

`main` is protected. Work on `feat/<short-name>` or `fix/<short-name>` branches, open a pull request using the template, and merge after one approving review and green CI.

## Next steps

1. Auth routes: register, login, refresh, logout (JWT; the token carries the user ID only).
2. Clinic-resolution middleware in the API: `X-Clinic-Id` → `findActiveMembership` → `runWithScope`; 403 otherwise; Prisma `P2025` → 404.
3. Routes: patient entries (CRUD), patient share switch, doctor's patient list and shared entries, "my memberships" for the clinic picker.
4. Tighten `CareAssignment` rules in the scoped client: only the patient changes `sharesEntries` on their own assignments; only admins create or end assignments.
5. Web: login, clinic picker, patient diary, doctor patient list.

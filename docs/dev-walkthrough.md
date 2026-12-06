# Personal Health Log: Developer Walkthrough

* **Author:** Sam
* **Date:** 2026-12-01
* **Version:** 2 (the repository on the bootcamp starter: NestJS, Next.js, Prisma 7)
* **Covers:** the repository at `personal-health-log` with the core schema (`core-schema-v3`).

This walkthrough explains what the setup commands did, how to look inside the database, and what the tests prove. Every query here was run against the seeded data.

## 1. The moving parts

| Part | What it is | Where it lives |
| --- | --- | --- |
| **Docker containers** | Postgres (with pgvector), Redis and Mailpit, running in the background so nobody installs them by hand | `docker-compose.yml` |
| **Two databases** | `phl` for development (your seed data stays there) and `phl_test` for the tests (wiped on every test) | Inside the Postgres container, on your port 5433 |
| **Prisma** | Turns `schema.prisma` into tables (migrations) and into a typed TypeScript client for queries | `packages/database/prisma/` |
| **The scoped client** | The Prisma client wrapped in the clinic filter. Feature code uses only this | `packages/database/src/tenancy/scoped-client.ts` |
| **`.env` files** | Settings such as database addresses. Not in Git, because real ones hold passwords | `apps/api/`, `apps/web/` and `packages/database/` |

## 2. What each setup command did

`npm run setup` (`scripts/setup.mjs`) runs these steps in order. It is safe to re-run.

| Step | What happened |
| --- | --- |
| Check Node and Docker | Stops with a message if Node is older than `.nvmrc` says or Docker is not running |
| Create `.env` files | Copied each `.env.example` to `.env` in `apps/api`, `apps/web` and `packages/database`, keeping any that exist. Prisma reads `packages/database/.env` to find the database |
| `npm install` | Downloaded the libraries for every app and package into one shared `node_modules` folder |
| `npm run services:init` | Started Postgres, Redis and Mailpit in the background and waited until they were healthy. The first time, Postgres also ran `scripts/init-test-db.sql`, which created the `phl_test` database. Data is kept in a Docker volume, so it survives restarts |
| `npm run db:deploy` | Applied every file in `packages/database/prisma/migrations/` to `phl` and recorded them in a table called `_prisma_migrations`. `deploy` only applies existing migration files and never creates new ones |
| `npm run db:seed` | Regenerated the Prisma client, then ran `prisma/seed.ts`, which calls `seedDemoData()`: two clinics, six people, eight memberships, four assignments, four entries. It skips itself if clinics already exist |

Two more commands you will meet:

| Command | What it does |
| --- | --- |
| `npm run db:migrate -- --name <change>` | Runs `prisma migrate dev` against `phl`: writes a new migration file from your schema changes, applies it, and regenerates the client |
| `docker compose down -v` | Stops the containers and deletes the volumes (`-v`), so the next `npm run setup` starts from empty databases |

## 3. Looking inside the database

### Prisma Studio (data, in the browser)

```bash
cd packages/database
npx prisma studio            # opens http://localhost:5555
```

Click a table to see rows; click a link (for example a membership's `user`) to follow it. Studio shows the code names (`Membership`, `clinicId`).

### psql (SQL, in the terminal)

```bash
docker compose exec postgres psql -U phl -d phl        # dev database
docker compose exec postgres psql -U phl -d phl_test   # test database
```

Useful commands at the `phl=#` prompt:

| Command | Does |
| --- | --- |
| `\dt` | List tables |
| `\d memberships` | Columns, indexes and foreign keys of one table |
| `\x` | Toggle one-column-per-line display (good for wide rows) |
| `\q` | Quit |

Multi-line queries can be pasted as they are; a query runs when it ends with `;`. To run one query without opening the prompt: `docker compose exec postgres psql -U phl -d phl -c "SELECT ..."`.

### Queries to try

**Who belongs where, in which role:**

```sql
SELECT u.name AS person, c.name AS clinic, m.roles, m.removed_at
FROM memberships m
JOIN users u   ON u.id = m.user_id
JOIN clinics c ON c.id = m.clinic_id
ORDER BY clinic, person;
```

Dr Saab appears twice (one row per clinic), Dr Haddad has two roles in one row, and Maya is a patient at both clinics.

**Which doctor looks after which patient, and who shares:**

```sql
SELECT c.name AS clinic, du.name AS doctor, pu.name AS patient, a.shares_entries
FROM care_assignments a
JOIN clinics c      ON c.id = a.clinic_id
JOIN memberships dm ON dm.id = a.doctor_id  JOIN users du ON du.id = dm.user_id
JOIN memberships pm ON pm.id = a.patient_id JOIN users pu ON pu.id = pm.user_id
ORDER BY clinic, doctor, patient;
```

`doctor_id` and `patient_id` hold membership IDs, so the query goes through `memberships` twice to reach the names. The seed matches the brief and adds Maya, assigned to Dr Saab at both clinics: Cedar has Maya (sharing) and Rana (not sharing); Harbour has Karim and Maya (both sharing).

**Every entry, with its owner:**

```sql
SELECT c.name AS clinic, u.name AS patient, e.occurred_at::date AS day, e.note
FROM entries e
JOIN clinics c     ON c.id = e.clinic_id
JOIN memberships m ON m.id = e.patient_id
JOIN users u       ON u.id = m.user_id
ORDER BY clinic, patient;
```

**What Dr Saab sees at Harbour** (the doctor rule, written in SQL):

```sql
SELECT u.name AS patient, e.note
FROM entries e
JOIN memberships pm      ON pm.id = e.patient_id AND pm.removed_at IS NULL
JOIN users u             ON u.id = pm.user_id
JOIN care_assignments a  ON a.patient_id = e.patient_id AND a.shares_entries
JOIN memberships dm      ON dm.id = a.doctor_id
JOIN users du            ON du.id = dm.user_id
JOIN clinics c           ON c.id = e.clinic_id
WHERE du.name = 'Dr Saab' AND c.name = 'Harbour Clinic';
```

Result: Karim's and Maya's Harbour entries. Change the clinic to `'Cedar Clinic'` and you get only Maya's Cedar entry, because Rana has not shared.

**Rana turns sharing on, then the Cedar query above shows her entry too:**

```sql
UPDATE care_assignments SET shares_entries = true
WHERE patient_id = (SELECT m.id FROM memberships m JOIN users u ON u.id = m.user_id WHERE u.name = 'Rana');
```

**The database refusing to link two clinics:**

```sql
INSERT INTO care_assignments (clinic_id, doctor_id, patient_id)
SELECT (SELECT id FROM clinics WHERE name = 'Cedar Clinic'),
       (SELECT m.id FROM memberships m JOIN users u ON u.id = m.user_id
          JOIN clinics c ON c.id = m.clinic_id
        WHERE u.name = 'Dr Saab' AND c.name = 'Harbour Clinic'),
       (SELECT m.id FROM memberships m JOIN users u ON u.id = m.user_id WHERE u.name = 'Rana');
```

This tries to assign Dr Saab's **Harbour** membership to a **Cedar** patient. Postgres answers `violates foreign key constraint "care_assignments_clinic_id_doctor_id_fkey"`: the pair (Cedar, Saab-at-Harbour) does not exist in `memberships`. Run `\d care_assignments` to see the three foreign keys that enforce this.

**Which migrations have run:**

```sql
SELECT migration_name, finished_at FROM _prisma_migrations;
```

Changed the data and want it back? `npm run db:reset` drops the dev database, re-applies the migrations and re-seeds.

## 4. The tests

### How they work

Before the first test, `test/global-setup.ts` applies the migrations to `phl_test`. Each test then starts from the same state: `resetAndSeed()` empties every table and loads the demo data into `phl_test`. Tests then act as a person with the `as()` helper:

```ts
const rows = await as('saab', 'harbour', () => db.entry.findMany());
```

`as()` does what the API does on each request (in `ClinicScopeGuard`): it calls `findActiveMembership(prisma, user, clinic)` (no membership, or a removed one, means refused) and runs the code inside `runWithScope({ clinicId, membershipId, roles })`. Inside that scope, every query through `db` is filtered by the clinic, and entry queries also by the owner rule. Note that `db.entry.findMany()` has no `where`: the filter adds it.

### What each test proves

| Test | Rule it proves |
| --- | --- |
| Patients see only their own entries | Owner filter for patients |
| Patients create entries owned by themselves | `clinicId` and `patientId` come from the scope, not the caller |
| Patients cannot read another patient's entry by ID | Even a known ID returns nothing (the API will answer 404) |
| A patient at two clinics keeps two diaries | Maya's Cedar and Harbour entries never mix |
| Doctors cannot read until the patient shares | Both gates: assignment **and** `sharesEntries` |
| Unassigned doctors see nothing | Same clinic is not enough |
| A doctor at two clinics sees one clinic at a time | Maya's Cedar entry is invisible to Dr Saab acting at Harbour |
| Doctors cannot change entries | Write attempts match no row (Prisma error `P2025`, which the API will turn into 404) |
| Admins never read entries | Nour sees an empty list |
| Removed members lose that clinic only | Dr Saab removed at Cedar still works at Harbour |
| The database refuses an assignment across clinics | The composite foreign keys, tested without the filter |
| No scope means no query | Forgetting `runWithScope` throws instead of returning everything |
| A clinicId that differs from the active clinic is refused | Callers cannot write into another clinic |

### Running them

```bash
npm run test:e2e                            # all database and API tests, from the repository root
cd packages/database
npx vitest run -t "doctors"                 # only tests whose name contains "doctors"
npx vitest                                  # watch mode: re-runs on every file save
```

### Prove the tests catch mistakes

In `packages/database/src/tenancy/scoped-client.ts`, find:

```ts
return model === 'Entry'
  ? { AND: [base, entryOwnerFilter(scope, operation)] }
  : base;
```

Change it to `return base;` (clinic filter only, no owner rule) and run `npm run test:e2e`. Seven tests fail: every patient, doctor and admin rule. Undo the change and they pass again. This is the check that matters: a test suite that cannot fail proves nothing.

### One lesson already learned

Prisma queries are *lazy*: nothing runs until the query is awaited. An early version of `runWithScope` returned the query without awaiting it, so the query ran after the scope had ended and failed with "No request scope". `runWithScope` now awaits inside the scope. Keep the pattern: always `await` database calls inside the request handler.

## 5. Words used here

| Word | Meaning |
| --- | --- |
| Tenant | A clinic. Clinic data never crosses between tenants |
| Membership | One person at one clinic, with their roles there |
| Migration | A SQL file that changes the database structure; committed, applied in order, never edited after merge |
| Seed | Demo data loaded into an empty database |
| Scope | The active clinic, membership and roles for one request |
| Scoped client | Prisma with the clinic filter built in: `scopedClient(prisma)`, injected in the API as `SCOPED_DB` |

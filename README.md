# Personal Health Log

Onramp Cohort 6 — Group 8

## Team
- Fakhreddine Abi Hamda
- Mohamad Hassan Ismail
- Sam Abousaid

## About

A multi-tenant health diary for the OnRamp AI-enhanced software engineering course. Each clinic is a tenant. Patients keep a diary that only they can read. Doctors see only the reports a patient shares with them (not built yet). Nothing crosses between clinics.

The app is built on the bootcamp starter: its sign-in, API and web scaffolding, with our own schema and clinic isolation in place of the starter's organization model. The schema design is in [`docs/schema.md`](docs/schema.md) and the diagram in [`docs/schema-erd.md`](docs/schema-erd.md). The [API reference](docs/api.md) lists every route. New to the repo? Read [`docs/dev-walkthrough.md`](docs/dev-walkthrough.md): what the setup does, how to query the database, and what the tests prove.

| Layer | Tech |
| --- | --- |
| API | NestJS 11, Zod validation, BullMQ |
| Web | Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui, SWR |
| Database | PostgreSQL 18 with pgvector, via Prisma 7 |
| Queue | Redis and BullMQ |
| Email (dev) | Mailpit |
| Build | Turborepo |

## Quick start

Requires [Node.js 24](https://nodejs.org/) or newer and [Docker](https://www.docker.com/), running.

```bash
npm run setup   # first time, and after pulling changes to dependencies or migrations
npm run dev
```

- Web: <http://localhost:3000>
- API: <http://localhost:3001> (<http://localhost:3001/health> answers without signing in)
- Mailpit, which catches every email the app sends: <http://localhost:8025>

`npm run setup` checks Node and Docker, creates the `.env` files from the `.env.example` files, installs dependencies, starts Postgres, Redis and Mailpit, applies the migrations and seeds the demo data. It is safe to re-run and never overwrites a `.env` file.

### Signing in

There are no passwords. Request a link at <http://localhost:3000/login> with one of the seeded emails, then open it from Mailpit.

| Person | Email | Cedar Clinic | Harbour Clinic |
| --- | --- | --- | --- |
| Dr Haddad | `haddad@cedar.test` | DOCTOR, ADMIN | |
| Dr Saab | `saab@clinics.test` | DOCTOR | DOCTOR |
| Nour | `nour@harbour.test` | | ADMIN |
| Rana | `rana@example.test` | PATIENT | |
| Karim | `karim@example.test` | | PATIENT |
| Maya | `maya@example.test` | PATIENT | PATIENT |

### Creating a clinic

Only our team creates clinics, with a command. It also makes the first admin, who then signs in like anyone else:

```bash
npm run clinic:create -- --name="Olive Clinic" --admin-name="Lina Haddad" --admin-email=lina@olive.test
```

If the email already has an account, that person becomes the admin and keeps their name.

## How clinic isolation works

1. The user signs in with a magic link; the API sets the `phl_session` cookie. The session identifies the user only, never a clinic.
2. A request that acts in a clinic sends the `X-Clinic-Id` header. Routes opt in with `@ClinicScoped()`, optionally naming roles: `@ClinicScoped('DOCTOR')`.
3. `ClinicScopeGuard` loads the user's membership at that clinic with `findActiveMembership`. No header means 400; no membership, a removed one, or a missing role means 403.
4. `ClinicScopeInterceptor` runs the handler inside the scope `{ clinicId, membershipId, roles }`, built from the membership.
5. Feature code uses the scoped client (`SCOPED_DB`). It limits every query to the active clinic and to what the caller's role allows; the rules are in [`docs/schema.md`](docs/schema.md#who-can-see-what).
6. Queries without a scope throw, and so does anything the scoped client does not recognise.

The scoped client also refuses raw SQL and relations that would reach protected rows. Query each clinic model directly, for example `db.entry`.

| Route | Scope | Returns |
| --- | --- | --- |
| `GET /clinics` | Signed-in user | The user's active memberships, for the clinic picker |
| `GET /members` | Clinic, `ADMIN` | The clinic's members, for its admins |
| `GET /members/:id/assignments` | Clinic, `ADMIN` | Who a doctor or patient can be assigned to. `PATCH` changes it |
| `GET /invitations` | Clinic, `ADMIN` | Invitations nobody accepted yet. Admins also send, send again and cancel |
| `POST /entries` | Clinic, `PATIENT` | Adds an entry |
| `PUT /entries/:id` | Clinic, `PATIENT` | Replaces an entry |
| `DELETE /entries/:id` | Clinic, `PATIENT` | Deletes an entry |
| `GET /diary/days/:date` | Clinic, `PATIENT` | One diary day |
| `GET /diary/calendar` | Clinic, `PATIENT` | How many entries fall on each day of a month |
| `POST /diary/search` | Clinic, `PATIENT` | Matching entries, newest first |
| `POST /sleep` | Clinic, `PATIENT` | Adds a sleep period |
| `PUT /sleep/:id` | Clinic, `PATIENT` | Replaces a sleep period |
| `DELETE /sleep/:id` | Clinic, `PATIENT` | Deletes a sleep period |
| `GET /medications` | Clinic, `PATIENT` | Current and stopped medications, with earlier doses |
| `POST /medications` | Clinic, `PATIENT` | Adds a medication |
| `PUT /medications/:id` | Clinic, `PATIENT` | Corrects or changes a medication |
| `DELETE /medications/:id` | Clinic, `PATIENT` | Deletes a medication with no recorded doses |
| `POST /medications/:id/stop` | Clinic, `PATIENT` | Stops a medication |
| `PUT /medications/:id/doses/due` | Clinic, `PATIENT` | Records a due dose |
| `POST /medications/:id/doses` | Clinic, `PATIENT` | Records a when-needed dose |
| `PUT /doses/:id` | Clinic, `PATIENT` | Corrects a recorded dose |
| `DELETE /doses/:id` | Clinic, `PATIENT` | Undoes a recorded dose |
| `GET /symptoms` | Clinic, `PATIENT` | The library and the patient's own symptom names |
| `GET /patients` | Clinic, `DOCTOR` | The doctor's assigned patients |

The scope code lives in `packages/database/src/tenancy/`; the API side in `apps/api/src/clinics/`.

**Conventions**

- Code uses TypeScript names (`Membership`, `clinicId`); the database uses Postgres names (`memberships`, `clinic_id`). Every new model needs `@@map("plural_snake_case")` and every multi-word field `@map("snake_case")`.
- Fields that name a person in a role (`patientId`, `doctorId`) point to `Membership.id`, never `User.id`.
- The tenant column is `clinicId` (`clinic_id` in SQL).
- IDs are UUIDs generated by the database; timestamps are `timestamptz`.
- Migrations are created with `npm run db:migrate -- --name <change>` and never edited after merge.
- Request and response shapes live in `packages/contracts` as Zod schemas, shared by the API and the web app.

[`AGENTS.md`](AGENTS.md) holds the full set of rules for contributors and AI assistants.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run web and API with hot reload (`Ctrl+C` to stop) |
| `npm run services:init` | Start Postgres, Redis and Mailpit (after a reboot) |
| `npm run services:stop` | Stop them, keeping your data |
| `npm test` | Unit and screen tests (no services needed) |
| `npm run test:int` | Clinic isolation tests against `phl_test`, and API tests against `phl_api_test`. Your dev data is not touched |
| `npm run test:e2e` | Browser tests of the whole app, on `phl_api_test`. Stop `npm run dev` first, and do not run it together with `test:int`. The first time, run `npx playwright install chromium` |
| `npm run lint` / `npm run check-types` | Lint and type-check every package |
| `npm run format` | Format code (Prettier; `docs/` and this README are left as written) |
| `npm run db:migrate -- --name <change>` | Create and apply a migration from schema changes, and regenerate the client |
| `npm run db:deploy` | Apply existing migrations, for example after pulling |
| `npm run db:seed` | Seed the demo data (skips if clinics exist) |
| `npm run db:reset` | Delete **all** dev data, re-apply migrations and re-seed |

Pass `-- --ui=stream` to run a command with normal stream UI, instead of Turbo's TUI, e.g:
`npm run test:int -- --ui=stream`

To test a specific suite directly, without Turbo, you can also use the --workspace argument:
`npm run test:int --workspace=@repo/db      # isolation tests only`
`npm run test:int --workspace=api           # API integration tests only`
`npm test --workspace=web                   # screen tests only`

To look at the database: `cd packages/database && npx prisma studio` (data, in the browser), or `docker compose exec postgres psql -U phl -d phl` then `\dt` and `\d memberships` (structure).

## Layout

```
apps/
  api/                    NestJS API: auth, clinics (scope guard), members, invitations, entries, patients, mail
  web/                    Next.js app: login, invitations, clinic picker, members, patient dashboard,
                          doctor's patient list
packages/
  database/               Prisma schema, migrations, seed, clinic scope, isolation tests
  contracts/              Zod request and response schemas shared by api and web
  time/                   Local date, time and zone conversion for the diary
  eslint-config/          Shared ESLint config
  typescript-config/      Shared TypeScript configs
scripts/                  setup.mjs, init-test-db.sql (creates phl_test)
docs/                     Design docs and developer guides
```

[`docs/repo-layout.md`](docs/repo-layout.md) has the full layout, with what each main file does.

## Quality gates

There are no local git hooks. CI (`.github/workflows/ci.yml`) runs on every pull request: lint, type check, unit and screen tests, format check and build, then `npm run setup` from a clean checkout, `npm run dev`, a check that every schema change has a migration, and the integration tests. A separate job runs the browser tests. It also checks that merged migrations are unchanged, that commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), and the size of the pull request (a warning over 400 changed lines, a failure over 1,000). To run the same checks before pushing:

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:int
npm run test:e2e
```

## Branching

Never push to `main`. Work on `<type>/<short-name>` branches, such as `feat/invitations-api`, open a pull request using the template, and merge with a merge commit, not a squash, after one approving review and green CI. GitHub does not enforce this yet: a repository admin still has to protect `main` and require the `ci-passed` check.

## Troubleshooting

Run `npm run setup` again first; it fixes most problems.

- **Port already in use:** Postgres uses 5433, Redis 6380, Mailpit 8025 and 1025, web 3000, API 3001.
- **`phl_test` does not exist:** The database is created only when the Postgres volume is new. Run `docker compose down -v` (deletes local data) and `npm run setup`.
- **Too many requests while testing by hand:** Limits are kept in Redis, so a restart does not reset them. Wait, or run `docker compose exec redis redis-cli FLUSHDB`, which also drops emails that are waiting.
- **`Can't reach database server`:** The services are not running. Run `npm run services:init`.
- **`@repo/contracts` types not found:** `npx tsc -p packages/contracts`.
- **Prisma client out of date:** `npm run db:generate`.
- **`Invalid environment variables` on API startup:** Compare `apps/api/.env` with `apps/api/.env.example`.

## Not built yet

- **Reports:** building a report from the diary, sharing it with a doctor, and the doctor's view of it.
- **Members:** changing roles, and removing or restoring people. Admins can invite people and assign doctors.
- **Membership and assignment rules:** those marked **(not enforced yet)** in [`docs/schema.md`](docs/schema.md).
- **AI:** no provider, embeddings or AI features. The Postgres image has pgvector available, but no migration enables it.

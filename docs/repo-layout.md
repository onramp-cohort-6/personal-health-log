# Repository Layout

What the main folders and files in the repository do. Boilerplate (lint, format and editor settings, lockfiles, `.gitignore`, `.env.example` files) and the generated Prisma client are left out. Folders that hold only starter code stop at one line; folders with our own code go down to the file.

```
personal-health-log/
├── apps/
│   ├── api/                             # NestJS API, port 3001
│   │   ├── src/
│   │   │   ├── main.ts                  # Starts the API on port 3001
│   │   │   ├── app.module.ts            # Root module: config, BullMQ, and every feature module
│   │   │   ├── app.setup.ts             # Cookies, CORS and shutdown hooks, shared with the e2e tests
│   │   │   ├── app.controller.ts        # GET /health, the public liveness check
│   │   │   ├── auth/                    # Magic-link sign-in, sessions (Postgres + Redis), global AuthGuard,
│   │   │   │                            # @Public and @CurrentUser
│   │   │   ├── clinics/                 # Clinic scope for requests, and GET /clinics
│   │   │   │   ├── clinic-scoped.decorator.ts  # @ClinicScoped(...roles): puts a route in one clinic
│   │   │   │   ├── clinic-scope.guard.ts       # X-Clinic-Id → active membership → scope; 400 or 403 otherwise
│   │   │   │   ├── clinic-scope.interceptor.ts # Runs the route handler inside that scope
│   │   │   │   └── clinics.service.ts          # The user's active memberships, for the clinic picker
│   │   │   ├── entries/                 # GET /entries: the pattern for a clinic-scoped feature
│   │   │   ├── patients/                # GET /patients: a doctor's assigned patients
│   │   │   ├── database/
│   │   │   │   ├── prisma.service.ts    # The plain Prisma client: users, sessions, pre-clinic lookups
│   │   │   │   └── scoped-db.ts         # SCOPED_DB: the scoped client, for all clinic data
│   │   │   ├── mail/                    # BullMQ mail queue and worker; sends through Mailpit in dev
│   │   │   ├── config/                  # Checks environment variables at startup
│   │   │   └── common/                  # ZodValidationPipe for request bodies and queries
│   │   └── test/                        # e2e tests against the seeded dev database, including clinic
│   │                                    # isolation over HTTP
│   └── web/                             # Next.js app, port 3000
│       ├── app/
│       │   ├── login/                   # Request a magic link
│       │   ├── auth/verify/             # Opens the emailed link and signs in
│       │   ├── (authenticated)/         # Signed-in pages, with the top bar
│       │   │   ├── dashboard/           # Landing page: a doctor's clinics; patients go straight to their clinic
│       │   │   ├── clinics/[clinicId]/  # Patient dashboard (only the entries list has real data);
│       │   │   │                        # patients/ is the doctor's patient list
│       │   │   └── settings/            # Placeholder
│       │   └── layout.tsx               # Root layout: font, SWR provider, toasts
│       ├── components/                  # Top bar with clinic selector; ui/ holds shadcn components (do not hand-edit)
│       ├── hooks/                       # SWR hooks, one per resource (auth, clinics, entries, patients), and
│       │                                # use-active-clinic
│       ├── lib/
│       │   ├── api.ts                   # fetch wrapper: sends the session cookie, turns errors into ApiError
│       │   └── active-clinic.ts         # Remembers the last clinic used; picks each role's home page
│       ├── test/                        # Page tests, one file per page
│       │   ├── render.tsx               # renderPage: renders a page with a fake API
│       │   ├── fixtures.ts              # Sample user, clinics and roles
│       │   └── setup.ts                 # Matchers, clean-up, and stand-ins for what jsdom lacks
│       └── proxy.ts                     # Sends signed-out visitors to /login, signed-in ones to /dashboard
├── packages/
│   ├── database/                        # @repo/db: schema, migrations, seed, clinic scope, isolation tests
│   │   ├── prisma/
│   │   │   ├── schema.prisma            # The schema: clinics and members, the patient's diary,
│   │   │   │                            # sign-in
│   │   │   ├── migrations/              # SQL migrations, applied in order, never edited after merge
│   │   │   ├── seed.ts                  # npm run db:seed: loads the demo data unless clinics exist
│   │   │   └── seed-data.ts             # Demo data: two clinics, six people, assignments and entries
│   │   ├── src/
│   │   │   ├── client.ts                # The plain Prisma client, for the seed, tests and scripts
│   │   │   ├── index.ts                 # What @repo/db exports
│   │   │   └── tenancy/                 # Clinic isolation, enforced in one place
│   │   │       ├── scope.ts             # The request scope (clinic, membership, roles) in AsyncLocalStorage
│   │   │       ├── scoped-client.ts     # Prisma extension: clinic filter on queries, owner rule on the diary
│   │   │       └── auth-lookups.ts      # Membership lookups that run before a clinic is known
│   │   ├── test/
│   │   │   ├── isolation.test.ts        # Proves the isolation rules against phl_test
│   │   │   ├── diary.test.ts            # The same for the diary tables, and the rules in the database
│   │   │   ├── global-setup.ts          # Applies migrations to phl_test before the tests
│   │   │   ├── env.ts                   # Points Prisma at phl_test
│   │   │   └── reset.ts                 # Empties the tables and re-seeds before each test
│   │   └── prisma.config.ts             # Prisma 7 config: schema and migration paths, seed command,
│   │                                    # database URL
│   ├── contracts/                       # @repo/contracts: Zod schemas for every request and response
│   │   └── src/                         # One folder per resource: auth, clinics, entries, patients, users,
│   │                                    # health
│   ├── eslint-config/                   # Shared ESLint config (starter)
│   └── typescript-config/               # Shared TypeScript configs (starter)
├── scripts/
│   ├── setup.mjs                        # npm run setup: .env files, install, services, migrations, seed
│   └── init-test-db.sql                 # Creates phl_test when the Postgres volume is new
├── docs/                                # Design docs and developer guides
│   ├── design/                          # What we build and why, and the plan for it, written before the code
│   ├── api.md                           # API reference
│   ├── repo-layout.md                   # This file
│   └── schema.md                        # The data model, its rules and the reasons
├── .github/
│   ├── workflows/ci.yml                 # CI: lint, types, unit tests, format, build; then setup, dev and
│   │                                    # e2e tests
│   └── pull_request_template.md         # PR checklist, including the clinic isolation rules
├── docker-compose.yml                   # Postgres 18 with pgvector, Redis, Mailpit
├── turbo.json                           # Turborepo tasks and their order (build before test, and so on)
├── package.json                         # Workspaces and the root npm scripts
├── AGENTS.md                            # Rules for every contributor and AI assistant
└── README.md                            # Overview, setup, isolation rules, commands
```

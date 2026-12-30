# Repository Layout

What the main folders and files in the repository do. Boilerplate (lint, format and editor settings, lockfiles, `.gitignore`, `.env.example` files) and the generated Prisma client are left out. Folders that hold only starter code stop at one line; folders with our own code go down to the file.

```
personal-health-log/
├── apps/
│   ├── api/                             # NestJS API, port 3001
│   │   ├── src/
│   │   │   ├── main.ts                  # Starts the API on port 3001
│   │   │   ├── app.module.ts            # Root module: config, BullMQ, and every feature module
│   │   │   ├── app.setup.ts             # Security headers, cookies, CORS, error filter and shutdown
│   │   │   │                            # hooks, shared with the integration tests
│   │   │   ├── app.controller.ts        # GET /health, the public liveness check
│   │   │   ├── auth/                    # Magic-link sign-in, sessions (Postgres + Redis), global AuthGuard,
│   │   │   │                            # @Public and @CurrentUser
│   │   │   ├── clinics/                 # Clinic scope for requests, and GET /clinics
│   │   │   │   ├── clinic-scoped.decorator.ts  # @ClinicScoped(...roles): puts a route in one clinic
│   │   │   │   ├── clinic-scope.guard.ts       # X-Clinic-Id → active membership → scope; 400 or 403 otherwise
│   │   │   │   ├── clinic-scope.interceptor.ts # Runs the route handler inside that scope
│   │   │   │   ├── clinics.service.ts          # The user's active memberships, for the clinic picker
│   │   │   │   └── create-clinic.command.ts    # npm run clinic:create: a clinic and its first admin
│   │   │   ├── members/                 # A clinic's members and who is assigned to whom, for its admins
│   │   │   ├── invitations/             # Inviting people, for admins; and opening or accepting a link
│   │   │   ├── entries/                 # POST, PUT and DELETE /entries: the patient's own entries
│   │   │   ├── symptoms/                # GET /symptoms: the library and the patient's own names
│   │   │   ├── sleep/                   # POST, PUT and DELETE /sleep: the patient's own sleep
│   │   │   ├── medications/             # GET, POST, PUT, DELETE /medications and POST .../stop
│   │   │   ├── doses/                   # Record, correct and undo doses
│   │   │   ├── diary/                   # GET /diary/days/:date, GET /diary/calendar, POST /diary/search
│   │   │   ├── patients/                # GET /patients: a doctor's assigned patients
│   │   │   ├── database/
│   │   │   │   ├── prisma.service.ts    # The plain Prisma client: users, sessions, pre-clinic lookups
│   │   │   │   └── scoped-db.ts         # SCOPED_DB: the scoped client, for all clinic data
│   │   │   ├── mail/                    # BullMQ mail queue and worker; sends through Mailpit in dev
│   │   │   ├── config/                  # Checks environment variables at startup
│   │   │   └── common/                  # ZodValidationPipe for request bodies and queries;
│   │   │                                # filters that turn known errors into 403, 404 or 409
│   │   └── test/                        # Integration tests over HTTP, on their own database
│   │                                    # (phl_api_test), including clinic isolation;
│   │                                    # *.e2e-spec.ts are browser tests of the whole app
│   └── web/                             # Next.js app, port 3000
│       ├── app/
│       │   ├── login/                   # Request a magic link
│       │   ├── auth/verify/             # Opens the emailed link and signs in
│       │   ├── invite/                  # Opens an invitation: create an account, sign in or accept
│       │   ├── (authenticated)/         # Signed-in pages, with the side menu and header
│       │   │   ├── dashboard/           # Landing page: goes to the last clinic; a doctor at several picks one
│       │   │   ├── clinics/[clinicId]/  # Sends each role to its home: diary/ for patients,
│       │   │   │                        # patients/ for doctors, members/ for other admins;
│       │   │   │                        # medications/ lists what a patient takes and took
│       │   │   └── settings/            # Placeholder
│       │   └── layout.tsx               # Root layout: font, SWR provider, toasts
│       ├── components/                  # Side menu, header, dialogs; ui/ holds shadcn components (do not hand-edit)
│       │   └── diary/                   # Day, Calendar, Search and Medications: navigator, entry form, moods, symptoms,
│       │                                # sleep, medications, doses, month grid, day summary, search results,
│       │                                # entry list, edit panel, and a confirmation
│       ├── hooks/                       # SWR hooks, one per resource (auth, clinics, entries, sleep,
│       │                                # medications, doses, diary day, diary calendar, diary search,
│       │                                # symptoms, invitations, members, patients), and use-active-clinic
│       ├── lib/
│       │   ├── api.ts                   # fetch wrapper: sends the session cookie, turns errors into ApiError
│       │   ├── navigation.ts            # The links of the side menu, by role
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
│   │   │   ├── seed-data.ts             # Demo data: two clinics, six people, assignments and entries
│   │   │   └── seed-history.ts          # About 30 days of entries, sleep and doses for Rana
│   │   ├── src/
│   │   │   ├── client.ts                # The plain Prisma client, for the seed, tests and scripts
│   │   │   ├── index.ts                 # What @repo/db exports
│   │   │   └── tenancy/                 # Clinic isolation, enforced in one place
│   │   │       ├── scope.ts             # The request scope (clinic, membership, roles) in AsyncLocalStorage
│   │   │       ├── scoped-client.ts     # Prisma extension: clinic filter on queries, owner rule on the diary
│   │   │       ├── auth-lookups.ts      # Membership lookups that run before a clinic is known
│   │   │       ├── clinic-setup.ts      # Creates a clinic and its first admin together
│   │   │       ├── accept-invitation.ts # Opening and accepting an invitation
│   │   │       ├── membership-changes.ts # Joining a clinic: locks it while its members change
│   │   │       └── membership-error.ts  # Why such a change was refused
│   │   ├── test/
│   │   │   ├── isolation.test.ts        # Proves the isolation rules against phl_test
│   │   │   ├── diary.test.ts            # The same for the diary tables, and the rules in the database
│   │   │   ├── clinic-setup.test.ts     # Creating a clinic: every row or none
│   │   │   ├── invitations.test.ts      # Who may see and send invitations
│   │   │   ├── activity.test.ts         # Who may see and add to the record of what happened
│   │   │   ├── accept-invitation.test.ts # Joining a clinic, also twice at once
│   │   │   ├── prepare.ts               # Prepares phl_api_test for the API's tests
│   │   │   ├── global-setup.ts          # Applies migrations to phl_test before the tests
│   │   │   ├── env.ts                   # Points Prisma at phl_test
│   │   │   └── reset.ts                 # Empties the tables and re-seeds before each test
│   │   └── prisma.config.ts             # Prisma 7 config: schema and migration paths, seed command,
│   │                                    # database URL
│   ├── contracts/                       # @repo/contracts: Zod schemas for every request and response
│   │   ├── src/                         # One folder per resource: auth, clinics, diary, entries, invitations,
│   │   │                                # doses, medications, members, patients, sleep, users, health
│   │   └── test/                        # What the request schemas accept and refuse
│   ├── time/                            # @repo/time: local date, time and zone conversion for the diary
│   │   ├── src/                         # The helper: moments, the 4 am diary day, sleep periods, dose times, and future times
│   │   └── test/                        # Zones, 4 am, Beirut clock changes, sleep periods, dose times, and future times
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
│   ├── workflows/ci.yml                 # CI: pull request rules; lint, types, tests, format, build;
│   │                                    # setup, dev and integration tests; browser tests
│   └── pull_request_template.md         # PR checklist, including the clinic isolation rules
├── docker-compose.yml                   # Postgres 18 with pgvector, Redis, Mailpit
├── turbo.json                           # Turborepo tasks and their order (build before test, and so on)
├── package.json                         # Workspaces and the root npm scripts
├── AGENTS.md                            # Rules for every contributor and AI assistant
└── README.md                            # Overview, setup, isolation rules, commands
```

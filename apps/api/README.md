# API

NestJS backend on port 3001.

## Development

```bash
npm run dev          # Start in watch mode
npm run test         # Unit tests
npm run test:int     # Integration tests on their own database (needs the services)
npm run test:e2e     # Browser tests of the whole app (needs the services, and ports 3000 and 3001)
npm run lint:fix     # Auto-fix lint + formatting
```

## Generate scaffolding

```bash
nest generate module <name>
nest generate service <name>
nest generate controller <name>
```

## Structure

```
src/
  auth/           # Magic-link auth, guards, decorators, session service
  clinics/        # GET /clinics, the clinic:create command, and @ClinicScoped: X-Clinic-Id → membership → scope
  entries/        # POST, PUT and DELETE /entries, the patient's own entries
  symptoms/       # GET /symptoms
  sleep/          # POST, PUT and DELETE /sleep, the patient's own sleep
  medications/    # POST, PUT, DELETE /medications and POST .../stop
  doses/          # Due and when-needed doses for a diary day
  diary/          # GET /diary/days/:date
  invitations/    # Inviting people (admins), and opening or accepting a link
  members/        # /members, a clinic's members for its admins
  patients/       # GET /patients, a doctor's assigned patients
  database/       # PrismaService and the scoped client (SCOPED_DB)
  mail/           # BullMQ queue + processor for outbound email
  config/         # Environment variable validation
  common/         # ZodValidationPipe, and the filters that turn known errors into 403, 404 or 409
```

## Conventions

Every route is described in [`docs/api.md`](../../docs/api.md). See [`../../AGENTS.md`](../../AGENTS.md) for the full set of rules. Highlights:

- DTOs come from [`@repo/contracts`](../../packages/contracts/) — never define them in this app.
- Validate every request with `ZodValidationPipe`.
- Clinic data only through the scoped client (`SCOPED_DB`); `PrismaService` for users, sessions and pre-clinic lookups.
- Clinic routes use `@ClinicScoped(...roles)`.

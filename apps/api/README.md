# API

NestJS backend on port 3001.

## Development

```bash
npm run dev          # Start in watch mode
npm run test         # Unit tests
npm run test:e2e     # E2E tests (needs the services and the seed: npm run setup)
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
  clinics/        # GET /clinics, and @ClinicScoped: X-Clinic-Id → membership → scope
  entries/        # GET /entries, the pattern for a clinic-scoped feature
  patients/       # GET /patients, a doctor's assigned patients
  database/       # PrismaService and the scoped client (SCOPED_DB)
  mail/           # BullMQ queue + processor for outbound email
  config/         # Environment variable validation
  common/         # ZodValidationPipe and cross-cutting utilities
```

## Conventions

See [`../../AGENTS.md`](../../AGENTS.md) for the full set. Highlights:

- DTOs come from [`@repo/contracts`](../../packages/contracts/) — never define them in this app.
- Validate every request with `ZodValidationPipe`.
- Clinic data only through the scoped client (`SCOPED_DB`); `PrismaService` for users, sessions and pre-clinic lookups.
- Clinic routes use `@ClinicScoped(...roles)`.

## Description

<!-- One or two sentences: what and why. What is left for later? -->

## Ticket

<!-- Link the ticket. Acceptance criteria met: -->

- [ ] ...

## How to test

1. <!-- e.g. npm run setup, then npm run dev -->
2. <!-- sign in as ..., open ..., do ... -->
3. <!-- expected result -->

Automated tests added:

- Unit:
- Integration:
- UI:
- Skipped levels and why:

## Context

<!-- Why this approach, alternatives, earlier pull requests it builds on. -->

## Screenshots

<!-- Before and after for any UI change. Delete for backend-only pull requests. -->

## AI (delete if not an AI change)

- Model, prompt version, temperature and max tokens:
- [ ] Output is validated with a schema from `packages/contracts`; bad output is retried once, then refused
- [ ] Tests use the mock provider
- [ ] "Not medical advice" is shown; nothing is saved until the patient confirms
- [ ] The prompt holds no names, emails or data the patient excluded
- [ ] Retrieval filters by clinic and patient in the SQL

## Impact on others

<!-- Contracts, migrations, env variables, dependencies. Who must run npm run setup? What does this unblock? -->

## Checklist

- [ ] Commits follow Conventional Commits; fixups are squashed
- [ ] Under 400 changed lines, or the reason it can't be split is above
- [ ] Clinic data is read and written only through the scoped client (`SCOPED_DB`), not `PrismaService` or `prisma`
- [ ] Clinic routes use `@ClinicScoped(...)`; wire shapes live in `packages/contracts`; `docs/api.md` is updated
- [ ] Schema change? Migration added with `npm run db:migrate -- --name <change>`; `docs/schema.md` and `docs/schema-erd.md` updated
- [ ] New behaviour has a test that was seen to fail first; a new clinic table has an isolation test
- [ ] `npm run lint`, `check-types`, `test`, `format:check`, `build` and `test:int` pass locally
- [ ] No secrets, debug logs or dead code

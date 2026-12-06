## What and why

<!-- One or two sentences. Link the issue or design section. -->

## How it was tested

- [ ] `npm test` and `npm run test:e2e` pass locally
- [ ] New behaviour has a test (isolation rules need an isolation test)

## Checklist

- [ ] Clinic data is read and written only through the scoped client (`SCOPED_DB`), not `PrismaService` or `prisma`
- [ ] Clinic routes use `@ClinicScoped(...)`; wire shapes live in `packages/contracts`
- [ ] Schema change? Migration added with `npm run db:migrate -- --name <change>`, never edited after merge
- [ ] No secrets, debug logs or dead code

## What and why

<!-- One or two sentences. Link the issue or design section. -->

## How it was tested

- [ ] `npm test` passes locally
- [ ] New behaviour has a test (isolation rules need an isolation test)

## Checklist

- [ ] Clinic data is read and written only through the scoped client (`db`), not `basePrisma`
- [ ] Schema change? Migration added with `npm run db:migrate`, never edited after merge
- [ ] No secrets, debug logs or dead code

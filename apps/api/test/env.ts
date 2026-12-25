/**
 * Points the API at its own test database and Redis database number, so tests
 * never touch dev data and a running `npm run dev` never picks up their jobs.
 * Values set here win over apps/api/.env.
 */
process.env.DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ??
  'postgresql://phl:phl@localhost:5433/phl_api_test';
process.env.REDIS_URL =
  process.env.API_TEST_REDIS_URL ?? 'redis://localhost:6380/1';

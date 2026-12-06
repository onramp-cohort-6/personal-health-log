import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load packages/database/.env, then point Prisma at the test database.
config({ path: resolve(import.meta.dirname, '../.env') });
if (!process.env.TEST_DATABASE_URL) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Copy packages/database/.env.example to packages/database/.env.',
  );
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

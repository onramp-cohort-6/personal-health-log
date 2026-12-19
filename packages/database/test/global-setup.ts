import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';

/** Bring the test database up to the latest migration before any test runs. */
export default function setup() {
  const root = resolve(import.meta.dirname, '..');
  config({ path: resolve(root, '.env'), quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Copy packages/database/.env.example to packages/database/.env.',
    );
  }
  execSync('npx prisma migrate deploy', {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}

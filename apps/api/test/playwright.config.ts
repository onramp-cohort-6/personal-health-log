import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';
// First: points the API started below at its test database and Redis database
import './env';

const root = resolve(__dirname, '../../..');

/**
 * Browser tests (e2e): the real web app, API, database, queue and email, used
 * the way a person would. They need ports 3000 and 3001, so stop `npm run dev`.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e-spec.ts',
  outputDir: '../test-results',
  globalSetup: './e2e-setup.ts',
  // One at a time: the tests share one database
  workers: 1,
  // The first visit to a page waits for Next.js to compile it
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:3000',
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      // Fresh demo data first, then the API on top of it
      command:
        'npm run db:prepare-test --workspace=@repo/db && npm run start --workspace=api',
      cwd: root,
      url: 'http://localhost:3001/health',
      timeout: 240_000,
      // Never test a running `npm run dev`: it uses the development database
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev --workspace=web',
      cwd: root,
      url: 'http://localhost:3000/login',
      timeout: 240_000,
      reuseExistingServer: false,
    },
  ],
});

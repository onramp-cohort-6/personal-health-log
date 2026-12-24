import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import './env';

/** Create or update the API test database, then load fresh demo data. */
export default function setup() {
  execSync('npm run db:prepare-test', {
    cwd: resolve(__dirname, '../../../packages/database'),
    stdio: 'inherit',
    env: process.env,
  });
}

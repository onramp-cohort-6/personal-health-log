import { prisma } from '../src/client';
import { resetAndSeed } from './reset';

/**
 * Empties the database in DATABASE_URL and loads the demo data. Used by the
 * API's integration tests, through `npm run db:prepare-test`.
 */
async function main() {
  const name = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to empty "${name}": not a test database.`);
  }
  await resetAndSeed();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

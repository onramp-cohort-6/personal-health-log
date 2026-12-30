import { prisma } from '../src/client';
import { seedDemoData } from './seed-data';
import { seedHistory } from './seed-history';

async function main() {
  const existing = await prisma.clinic.count();
  if (existing > 0) {
    console.log(
      'Database already has clinics; skipping seed. Use `npm run db:reset` to start over.',
    );
    return;
  }
  const result = await seedDemoData(prisma);
  await seedHistory(prisma, result);
  console.log('Seeded clinics:', result.clinics);
  console.log(
    'Sign in with any seeded email; the link arrives in Mailpit (http://localhost:8025).',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

import { PrismaClient } from "@prisma/client";
import { seedDemoData } from "./seed-data.js";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.clinic.count();
  if (existing > 0) {
    console.log("Database already has clinics; skipping seed. Use `npm run db:reset` to start over.");
    return;
  }
  const result = await seedDemoData(prisma);
  console.log("Seeded clinics:", result.clinics);
  console.log('All seeded accounts use the password "password123".');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

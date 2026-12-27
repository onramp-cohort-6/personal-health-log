import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import { clinicCreateRequestSchema } from '@repo/contracts';
import { createClinicWithAdmin, prisma } from '@repo/db';

/**
 * Creates a clinic and its first admin. Run by our team, never by a request:
 *
 *   npm run clinic:create -- --name="Olive Clinic" --admin-name="Lina Haddad" --admin-email=lina@olive.test
 */
export async function createClinicCommand(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      name: { type: 'string' },
      'admin-name': { type: 'string' },
      'admin-email': { type: 'string' },
    },
  });
  const parsed = clinicCreateRequestSchema.safeParse({
    name: values.name ?? '',
    adminName: values['admin-name'] ?? '',
    adminEmail: values['admin-email'] ?? '',
  });
  if (!parsed.success) {
    const options = {
      name: '--name',
      adminName: '--admin-name',
      adminEmail: '--admin-email',
    };
    throw new Error(
      parsed.error.issues
        .map(
          (i) => `${options[i.path[0] as keyof typeof options]}: ${i.message}`,
        )
        .join('\n'),
    );
  }
  return createClinicWithAdmin(prisma, parsed.data);
}

if (require.main === module) {
  const logger = new Logger('CreateClinic');
  createClinicCommand(process.argv.slice(2))
    .then(({ clinic, admin }) => {
      logger.log(`Created "${clinic.name}" (${clinic.id})`);
      logger.log(`Its admin is ${admin.name}, who signs in as ${admin.email}`);
    })
    .catch((error: Error) => {
      logger.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

import { scopedClient, type ScopedClient } from '@repo/db';
import { PrismaService } from './prisma.service';

/** Injection token for the scoped client: `@Inject(SCOPED_DB) db: ScopedClient`. */
export const SCOPED_DB = 'SCOPED_DB';

export type { ScopedClient };

export const scopedDbProvider = {
  provide: SCOPED_DB,
  useFactory: (prisma: PrismaService): ScopedClient => scopedClient(prisma),
  inject: [PrismaService],
};

import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { SCOPED_DB, scopedDbProvider } from './scoped-db';

@Global()
@Module({
  providers: [PrismaService, scopedDbProvider],
  exports: [PrismaService, SCOPED_DB],
})
export class DatabaseModule {}

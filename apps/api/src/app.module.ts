import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { ClinicsModule } from './clinics/clinics.module';
import { EntriesModule } from './entries/entries.module';
import { InvitationsModule } from './invitations/invitations.module';
import { MembersModule } from './members/members.module';
import { PatientsModule } from './patients/patients.module';
import { DatabaseModule } from './database/database.module';
import { validateEnv } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
    // Counts are kept in memory, per API process. If the API ever runs as
    // more than one instance, switch to Redis storage
    // (@nest-lab/throttler-storage-redis) so the limit is shared.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL,
      },
    }),
    DatabaseModule,
    AuthModule,
    MailModule,
    ClinicsModule,
    EntriesModule,
    InvitationsModule,
    MembersModule,
    PatientsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}

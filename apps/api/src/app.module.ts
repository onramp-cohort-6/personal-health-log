import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { ClinicsModule } from './clinics/clinics.module';
import { DiaryModule } from './diary/diary.module';
import { EntriesModule } from './entries/entries.module';
import { SleepModule } from './sleep/sleep.module';
import { MedicationsModule } from './medications/medications.module';
import { DosesModule } from './doses/doses.module';
import { InvitationsModule } from './invitations/invitations.module';
import { MembersModule } from './members/members.module';
import { PatientsModule } from './patients/patients.module';
import { SymptomsModule } from './symptoms/symptoms.module';
import { DatabaseModule } from './database/database.module';
import { validateEnv } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
    // Counts are kept in Redis, so every API process shares them and a
    // restart does not reset them
    ThrottlerModule.forRootAsync({
      useFactory: () => ({
        throttlers: [{ ttl: 60_000, limit: 60 }],
        errorMessage: 'Too many requests. Wait a few minutes and try again.',
        storage: new ThrottlerStorageRedisService(process.env.REDIS_URL),
      }),
    }),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL,
      },
    }),
    DatabaseModule,
    AuthModule,
    MailModule,
    ClinicsModule,
    DiaryModule,
    EntriesModule,
    SleepModule,
    MedicationsModule,
    DosesModule,
    InvitationsModule,
    MembersModule,
    PatientsModule,
    SymptomsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}

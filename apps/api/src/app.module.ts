import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { ClinicsModule } from './clinics/clinics.module';
import { EntriesModule } from './entries/entries.module';
import { PatientsModule } from './patients/patients.module';
import { DatabaseModule } from './database/database.module';
import { validateEnv } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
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
    PatientsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}

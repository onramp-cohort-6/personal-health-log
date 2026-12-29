import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';

export async function startApp() {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function cookieFor(app: INestApplication, email: string) {
  const prisma = app.get(PrismaService);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const sessionId = await app.get(SessionService).createSession(user.id);
  return `${SESSION_COOKIE_NAME}=${sessionId}`;
}

export async function clinicIds(prisma: PrismaService) {
  const clinics: Record<string, string> = {};
  for (const clinic of await prisma.clinic.findMany()) {
    clinics[clinic.name.split(' ')[0]!.toLowerCase()] = clinic.id;
  }
  return clinics;
}

import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { prisma as commandPrisma } from '@repo/db';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { createClinicCommand } from './../src/clinics/create-clinic.command';
import { PrismaService } from './../src/database/prisma.service';

describe('The clinic:create command (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
    // The command has its own connection, which would keep Jest running
    await commandPrisma.$disconnect();
  });

  const cookieFor = async (userId: string) =>
    `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(userId)}`;

  async function seeded(email: string, clinicName: string) {
    const { id, clinicId, userId } = await prisma.membership.findFirstOrThrow({
      where: { user: { email }, clinic: { name: clinicName } },
    });
    return { id, clinicId, cookie: await cookieFor(userId) };
  }

  const listMembers = (cookie: string, clinicId: string) =>
    request(app.getHttpServer())
      .get('/members')
      .set('Cookie', cookie)
      .set('X-Clinic-Id', clinicId);

  it('creates a clinic whose admin can sign in and act only there', async () => {
    const email = `lina-${randomUUID()}@olive.test`;
    const { clinic, admin } = await createClinicCommand([
      '--name= Olive Clinic ',
      '--admin-name=Lina Haddad',
      `--admin-email=${email.toUpperCase()}`,
    ]);
    expect(clinic.name).toBe('Olive Clinic');

    const cookie = await cookieFor(admin.id);
    const members = await listMembers(cookie, clinic.id).expect(200);
    expect(members.body).toMatchObject({
      members: [{ name: 'Lina Haddad', email, roles: ['ADMIN'] }],
      nextCursor: null,
    });
    const cedar = await seeded('haddad@cedar.test', 'Cedar Clinic');
    await listMembers(cookie, cedar.clinicId).expect(403);
  });

  it.each([
    [['--name=Fig Clinic'], '--admin-name: Enter at least 2 characters'],
    [
      ['--name=Fig Clinic', '--admin-name=Lina', '--admin-email=lina'],
      '--admin-email: Enter a valid email address',
    ],
    [['--nmae=Fig Clinic'], "Unknown option '--nmae'"],
    [
      ['--name=Cedar Clinic', '--admin-name=Lina', '--admin-email=l@fig.test'],
      'A clinic called "Cedar Clinic" already exists',
    ],
  ])('refuses %j and says why', async (args, message) => {
    await expect(createClinicCommand(args)).rejects.toThrow(message);
  });

  it('offers no route to create a clinic', async () => {
    const nour = await seeded('nour@harbour.test', 'Harbour Clinic');
    await request(app.getHttpServer())
      .post('/clinics')
      .set('Cookie', nour.cookie)
      .send({ name: 'Olive Clinic' })
      .expect(404);
  });
});

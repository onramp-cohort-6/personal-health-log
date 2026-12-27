import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { hashToken } from './../src/auth/hash-token';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';

describe('Opening an invitation link (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fern: { clinicId: string; invitedById: string };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    // Its own clinic, so the people who join here never show up in other tests
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'nour@harbour.test' },
    });
    const { clinicId, id } = await prisma.membership.create({
      data: {
        roles: ['ADMIN'],
        user: { connect: { id: admin.id } },
        clinic: { create: { name: 'Fern Clinic' } },
      },
    });
    fern = { clinicId, invitedById: id };
  });

  afterAll(async () => {
    await app.close();
  });

  /** The admin of Fern Clinic invites a patient. Returns the emailed token. */
  async function invite(email: string, expiresAt = Date.now() + 60_000) {
    const token = randomBytes(32).toString('hex');
    await prisma.invitation.create({
      data: {
        ...fern,
        email,
        roles: ['PATIENT'],
        tokenHash: hashToken(token),
        expiresAt: new Date(expiresAt),
      },
    });
    return token;
  }

  /** A signed-in person who belongs to no clinic. */
  async function newcomer() {
    const user = await prisma.user.create({
      data: { name: 'Lina', email: `lina-${randomUUID()}@example.test` },
    });
    const session = await app.get(SessionService).createSession(user.id);
    return { user, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  const send = (path: string, body: object, cookie = '') =>
    request(app.getHttpServer()).post(path).set('Cookie', cookie).send(body);

  it('shows the invitation to whoever holds the link', async () => {
    const email = `p-${randomUUID()}@example.test`;
    const res = await send('/invitations/preview', {
      token: await invite(email),
    }).expect(200);
    expect(res.body).toEqual({
      clinicName: 'Fern Clinic',
      email,
      roles: ['PATIENT'],
      hasAccount: false,
    });
  });

  it('lets the invited person join, once', async () => {
    const { user, cookie } = await newcomer();
    const token = await invite(user.email);

    const res = await send('/invitations/accept', { token }, cookie).expect(
      200,
    );
    expect(res.body).toMatchObject({
      roles: ['PATIENT'],
      clinic: { name: 'Fern Clinic' },
    });
    const again = await send('/invitations/accept', { token }, cookie).expect(
      404,
    );
    expect(again.body).toMatchObject({
      message: 'This invitation link is not valid any more',
    });
  });

  const register = (token: string, name = 'Lina') =>
    send('/auth/register/invitation', { token, name }).set(
      'Origin',
      process.env.APP_URL,
    );

  it('creates an account for a new person and signs them in', async () => {
    const email = `p-${randomUUID()}@example.test`;
    const res = await register(await invite(email)).expect(201);
    expect(res.body).toMatchObject({
      user: { email, name: 'Lina', isConfirmed: true },
      membership: { roles: ['PATIENT'], clinic: { name: 'Fern Clinic' } },
    });

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', cookie)
      .expect(200);
  });

  it('never signs anyone in to an account that exists', async () => {
    const { user } = await newcomer();
    const res = await register(await invite(user.email)).expect(409);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('refuses registration from another site', async () => {
    const token = await invite(`p-${randomUUID()}@example.test`);
    await register(token).set('Origin', 'https://evil.example').expect(403);
  });

  it('refuses anyone else, and visitors', async () => {
    const { cookie } = await newcomer();
    const token = await invite(`p-${randomUUID()}@example.test`);
    await send('/invitations/accept', { token }, cookie).expect(403);
    await send('/invitations/accept', { token }).expect(401);
  });

  it('refuses links that are expired, unknown or malformed', async () => {
    const { user, cookie } = await newcomer();
    const expired = await invite(user.email, 0);
    for (const token of [expired, 'a'.repeat(64)]) {
      await send('/invitations/preview', { token }).expect(404);
      await send('/invitations/accept', { token }, cookie).expect(404);
    }
    await send('/invitations/preview', { token: 'x' }).expect(400);
  });
});

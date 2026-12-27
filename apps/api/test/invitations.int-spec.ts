import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import type {
  InvitationListResponse,
  InvitationResponse,
} from '@repo/contracts';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';
import { MAIL_QUEUE } from './../src/mail/mail.constants';
import type { SendInvitationJobData } from './../src/mail/mail.processor';

type Method = 'get' | 'post' | 'delete';

describe('Inviting people to a clinic (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let queue: jest.SpyInstance;
  let nour: { cookie: string; clinicId: string };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    // Look at the emails instead of sending them
    queue = jest
      .spyOn(app.get<Queue>(getQueueToken(MAIL_QUEUE)), 'add')
      .mockResolvedValue({} as never);
    nour = await member('nour@harbour.test', 'Harbour Clinic');
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(email: string, clinicName: string) {
    const { clinicId, userId } = await prisma.membership.findFirstOrThrow({
      where: { user: { email }, clinic: { name: clinicName } },
    });
    const session = await app.get(SessionService).createSession(userId);
    return { clinicId, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  const call = (
    who: { cookie: string; clinicId: string },
    method: Method,
    path = '',
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/invitations${path}`)
      .set('Cookie', who.cookie)
      .set('X-Clinic-Id', who.clinicId)
      .send(body);

  const newEmail = () => `p-${randomUUID()}@example.test`;
  const lastEmail = () =>
    (queue.mock.calls.at(-1) as [string, SendInvitationJobData])[1];

  it('saves the invitation and emails a link that is not in the response', async () => {
    const email = newEmail();
    const res = await call(nour, 'post', '', {
      email: email.toUpperCase(),
      roles: ['DOCTOR', 'ADMIN'],
    }).expect(201);
    expect(res.body).toMatchObject({
      email,
      invitedBy: 'Nour',
      expired: false,
    });

    const sent = lastEmail();
    expect(sent).toMatchObject({
      email,
      clinicName: 'Harbour Clinic',
      inviterName: 'Nour',
      role: 'doctor and admin',
    });
    const token = new URL(sent.link).hash.replace('#token=', '');
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const { id } = res.body as InvitationResponse;
    const { tokenHash } = await prisma.invitation.findUniqueOrThrow({
      where: { id },
    });
    // Only the hash is stored, and neither goes back to the admin
    expect(tokenHash).not.toBe(token);
    expect(JSON.stringify(res.body)).not.toContain(token);
    expect(JSON.stringify(res.body)).not.toContain(tokenHash);
  });

  it('keeps one invitation per email, with the newest roles and link', async () => {
    const email = newEmail();
    await call(nour, 'post', '', { email, roles: ['PATIENT'] }).expect(201);
    const first = lastEmail().link;
    await call(nour, 'post', '', { email, roles: ['DOCTOR'] }).expect(201);
    expect(lastEmail().link).not.toBe(first);

    const list = (await call(nour, 'get').expect(200))
      .body as InvitationListResponse;
    const mine = list.invitations.filter((i) => i.email === email);
    expect(mine.map((i) => i.roles)).toEqual([['DOCTOR']]);
  });

  it('answers two invitations at the same moment without an error', async () => {
    const body = { email: newEmail(), roles: ['PATIENT'] };
    const answers = await Promise.all([
      call(nour, 'post', '', body),
      call(nour, 'post', '', body),
    ]);
    for (const { status } of answers) expect([201, 409]).toContain(status);
  });

  it('sends again with a new link under a new job ID, and cancels', async () => {
    const email = newEmail();
    const created = await call(nour, 'post', '', {
      email,
      roles: ['PATIENT'],
    }).expect(201);
    const { id } = created.body as InvitationResponse;
    // Not right after the first email
    await call(nour, 'post', `/${id}/resend`).expect(429);
    await prisma.invitation.update({
      where: { id },
      data: {
        expiresAt: new Date(0),
        updatedAt: new Date(Date.now() - 61_000),
      },
    });

    const res = await call(nour, 'post', `/${id}/resend`).expect(200);
    expect(res.body).toMatchObject({ id, expired: false });
    const jobIds = queue.mock.calls
      .slice(-2)
      .map((c) => (c as [string, unknown, { jobId: string }])[2].jobId);
    expect(new Set(jobIds).size).toBe(2);

    await call(nour, 'delete', `/${id}`).expect(204);
    await call(nour, 'post', `/${id}/resend`).expect(404);

    // The record has each step that worked, and outlives the invitation
    const events = await prisma.activityEvent.findMany({
      where: { email },
      orderBy: { createdAt: 'asc' },
      select: { action: true, roles: true, clinicId: true },
    });
    const step = { roles: ['PATIENT'], clinicId: nour.clinicId };
    expect(events).toEqual([
      { ...step, action: 'INVITATION_SENT' },
      { ...step, action: 'INVITATION_SENT' },
      { ...step, action: 'INVITATION_CANCELLED' },
    ]);
  });

  it('refuses invitations that make no sense for a member', async () => {
    const invite = (email: string, roles: string[]) =>
      call(nour, 'post', '', { email, roles });
    await invite('karim@example.test', ['PATIENT']).expect(409); // already is
    await invite('karim@example.test', ['DOCTOR']).expect(409); // patient
    await invite('saab@clinics.test', ['PATIENT']).expect(409); // staff
    await invite('saab@clinics.test', ['ADMIN']).expect(201); // one more role
    await invite(newEmail(), ['PATIENT', 'DOCTOR']).expect(400);
    await invite('nobody', ['PATIENT']).expect(400);
  });

  it('invites someone who was removed again, but not as the other kind', async () => {
    const where = {
      clinicId_userId: {
        clinicId: nour.clinicId,
        userId: (
          await prisma.user.findUniqueOrThrow({
            where: { email: 'karim@example.test' },
          })
        ).id,
      },
    };
    await prisma.membership.update({ where, data: { removedAt: new Date() } });
    try {
      const invite = (roles: string[]) =>
        call(nour, 'post', '', { email: 'karim@example.test', roles });
      await invite(['DOCTOR']).expect(409);
      await invite(['PATIENT']).expect(201);
    } finally {
      await prisma.membership.update({ where, data: { removedAt: null } });
    }
  });

  it('refuses doctors, patients and admins of other clinics', async () => {
    const created = await call(nour, 'post', '', {
      email: newEmail(),
      roles: ['PATIENT'],
    }).expect(201);
    const { id } = created.body as InvitationResponse;

    for (const email of ['saab@clinics.test', 'karim@example.test']) {
      const who = await member(email, 'Harbour Clinic');
      await call(who, 'get').expect(403);
      await call(who, 'post', '', {
        email: newEmail(),
        roles: ['PATIENT'],
      }).expect(403);
      await call(who, 'delete', `/${id}`).expect(403);
    }
    // Another clinic's invitation looks like a missing one
    const haddad = await member('haddad@cedar.test', 'Cedar Clinic');
    await call(haddad, 'post', `/${id}/resend`).expect(404);
    await call(haddad, 'delete', `/${id}`).expect(404);
    const list = (await call(haddad, 'get').expect(200))
      .body as InvitationListResponse;
    expect(list.invitations.some((i) => i.id === id)).toBe(false);
  });
});

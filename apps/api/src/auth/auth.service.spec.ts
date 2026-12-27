import { HttpException, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { PrismaService } from '../database/prisma.service';
import { MAIL_QUEUE } from '../mail/mail.constants';
import { hashToken } from './hash-token';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    magicLink: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const sessionService = { createSession: jest.fn() };
  const mailQueue = { add: jest.fn() };
  const redis = { set: jest.fn(), ttl: jest.fn() };

  const user = {
    id: 'user-1',
    email: 'user@example.com',
    name: 'User',
    isConfirmed: true,
  };
  const magicLink = {
    id: 'link-1',
    userId: user.id,
    usedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    user,
  };

  beforeAll(() => {
    // The service builds the emailed link from APP_URL. Unit tests don't
    // load .env, so set it here.
    process.env.APP_URL = 'http://localhost:3000';
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    redis.set.mockResolvedValue('OK'); // no cooldown unless a test says so

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionService, useValue: sessionService },
        { provide: getQueueToken(MAIL_QUEUE), useValue: mailQueue },
        { provide: 'REDIS_CLIENT', useValue: redis },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('requestMagicLink', () => {
    it('does not reveal that an email is unknown', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.requestMagicLink('nobody@example.com'),
      ).resolves.toEqual({ success: true });
      expect(mailQueue.add).not.toHaveBeenCalled();
    });

    it('queues an email for a known user', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email);

      expect(prisma.magicLink.create).toHaveBeenCalledTimes(1);
      expect(mailQueue.add).toHaveBeenCalledTimes(1);
    });

    it('leads back to the invitation that asked for the link', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email, 'abc123');

      const [, data] = mailQueue.add.mock.calls[0] as [
        string,
        { magicLink: string },
      ];
      expect(data.magicLink).toMatch(/#invitation=abc123$/);
    });

    it('refuses a repeat during the cooldown before looking up the user', async () => {
      redis.set.mockResolvedValue(null); // the key is already there
      redis.ttl.mockResolvedValue(42);

      const error = await service
        .requestMagicLink('anyone@example.com')
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect((error as HttpException).getResponse()).toMatchObject({
        retryAfter: 42,
      });
      // Same answer whether or not the email has an account
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(mailQueue.add).not.toHaveBeenCalled();
    });

    it('keys the cooldown by the hash of the normalized email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await service.requestMagicLink('Rana@Example.test');

      expect(redis.set).toHaveBeenCalledWith(
        `link-cooldown:${hashToken('rana@example.test')}`,
        '1',
        'EX',
        60,
        'NX',
      );
    });

    it('leaves earlier links valid', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email);

      expect(prisma.magicLink.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('verifyMagicLink', () => {
    it('creates a session for a valid link', async () => {
      prisma.magicLink.findUnique.mockResolvedValue(magicLink);
      prisma.magicLink.updateMany.mockResolvedValue({ count: 1 });
      sessionService.createSession.mockResolvedValue('session-1');

      await expect(service.verifyMagicLink('token')).resolves.toEqual({
        sessionId: 'session-1',
        user,
      });
    });

    it.each([
      ['unknown', null],
      ['used', { ...magicLink, usedAt: new Date() }],
      ['expired', { ...magicLink, expiresAt: new Date(0) }],
    ])('rejects an %s link', async (_label, link) => {
      prisma.magicLink.findUnique.mockResolvedValue(link);

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('rejects when a concurrent request claims the link first', async () => {
      prisma.magicLink.findUnique.mockResolvedValue(magicLink);
      prisma.magicLink.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('stores only the hash of the emailed token', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email);

      // mock.calls is untyped (any), so give the arguments their real shape
      const [createArgs] = prisma.magicLink.create.mock.calls[0] as [
        { data: { tokenHash: string } },
      ];
      const [, job] = mailQueue.add.mock.calls[0] as [
        string,
        { magicLink: string },
      ];
      const token = new URL(job.magicLink).searchParams.get('token') ?? '';

      expect(createArgs.data.tokenHash).toBe(hashToken(token));
      expect(createArgs.data.tokenHash).not.toBe(token);
    });
  });
});

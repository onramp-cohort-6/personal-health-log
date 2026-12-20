import { SessionService } from './session.service';
import { hashToken } from './hash-token';

describe('SessionService', () => {
  const prisma = {
    session: {
      create: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
    },
    user: { findUnique: jest.fn() },
  };
  const redis = {
    setex: jest.fn(),
    get: jest.fn(),
    del: jest.fn(),
    quit: jest.fn(),
  };
  const row = {
    id: hashToken('raw'),
    userId: 'user-1',
    expiresAt: new Date(Date.now() + 60_000),
    user: { id: 'user-1' },
  };
  const service = new SessionService(prisma as never, redis as never);

  beforeEach(() => jest.resetAllMocks());

  it('stores the hash of the session ID, not the ID', async () => {
    const sessionId = await service.createSession('user-1');

    // mock.calls is untyped (any), so give the arguments their real shape
    const [createArgs] = prisma.session.create.mock.calls[0] as [
      { data: { id: string } },
    ];
    const [redisKey] = redis.setex.mock.calls[0] as [string];

    expect(createArgs.data.id).toBe(hashToken(sessionId));
    expect(redisKey).toBe(`session:${createArgs.data.id}`);
  });

  it('deletes by hash', async () => {
    await service.deleteSession('raw');

    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: hashToken('raw') },
    });
    expect(redis.del).toHaveBeenCalledWith(`session:${hashToken('raw')}`);
  });

  it('deletes an expired session by its hash', async () => {
    redis.get.mockResolvedValue(
      JSON.stringify({ userId: 'user-1', expiresAt: new Date(0) }),
    );

    await expect(service.validateSession('raw')).resolves.toBeNull();
    expect(redis.del).toHaveBeenCalledWith(`session:${hashToken('raw')}`);
  });

  it('re-caches a session found only in the database', async () => {
    redis.get.mockResolvedValue(null);
    prisma.session.findUnique.mockResolvedValue(row);

    await expect(service.validateSession('raw')).resolves.toEqual(row.user);
    expect(redis.setex).toHaveBeenCalled();
    expect(redis.del).not.toHaveBeenCalled();
  });

  it('does not re-cache a session deleted during validation', async () => {
    redis.get.mockResolvedValue(null);
    prisma.session.findUnique
      .mockResolvedValueOnce(row) // the first read finds it
      .mockResolvedValueOnce(null); // logout deleted it before the re-check

    await expect(service.validateSession('raw')).resolves.toBeNull();
    expect(redis.del).toHaveBeenCalledWith(`session:${hashToken('raw')}`);
  });
});

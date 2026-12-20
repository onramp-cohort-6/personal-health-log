import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomBytes } from 'crypto';
import Redis from 'ioredis';
import { PrismaService } from '../database/prisma.service';
import { SESSION_TTL_SECONDS } from './session.constants';
import type { User } from '@repo/db';
import { hashToken } from './hash-token';

const SESSION_PREFIX = 'session:';

export interface SessionData {
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class SessionService implements OnModuleDestroy {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  async onModuleDestroy() {
    await this.redis.quit();
  }

  /**
   * Creates a new session in both DB and Redis
   */
  async createSession(userId: string): Promise<string> {
    const sessionId = this.generateSessionId(); // goes in the cookie
    const id = hashToken(sessionId); // goes in the database and Redis
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

    await this.prisma.session.create({ data: { id, userId, expiresAt } });

    const sessionData: SessionData = { userId, expiresAt };
    await this.redis.setex(
      `${SESSION_PREFIX}${id}`,
      SESSION_TTL_SECONDS,
      JSON.stringify(sessionData),
    );

    this.logger.log(`Session created for user ${userId}`);
    return sessionId;
  }

  /**
   * Validates a session and returns the user if valid
   * Checks Redis first, falls back to DB on cache miss
   */
  async validateSession(sessionId: string): Promise<User | null> {
    const id = hashToken(sessionId);
    // Try Redis first (fast path)
    const cachedSession = await this.redis.get(`${SESSION_PREFIX}${id}`);

    if (cachedSession) {
      const sessionData = JSON.parse(cachedSession) as SessionData;

      // Check expiration
      if (new Date(sessionData.expiresAt) < new Date()) {
        await this.deleteById(id);
        return null;
      }

      // Get user from database
      return this.prisma.user.findUnique({
        where: { id: sessionData.userId },
      });
    }

    // Cache miss - check database
    const dbSession = await this.prisma.session.findUnique({
      where: { id: id },
      include: { user: true },
    });

    if (!dbSession) {
      return null;
    }

    // Check expiration
    if (dbSession.expiresAt < new Date()) {
      await this.deleteById(id);
      return null;
    }

    // Re-cache in Redis
    const remainingTtl = Math.floor(
      (dbSession.expiresAt.getTime() - Date.now()) / 1000,
    );

    if (remainingTtl > 0) {
      const key = `${SESSION_PREFIX}${id}`;
      const sessionData: SessionData = {
        userId: dbSession.userId,
        expiresAt: dbSession.expiresAt,
      };
      await this.redis.setex(key, remainingTtl, JSON.stringify(sessionData));

      // Logout may have deleted the session between the read above and the
      // write. If the row is gone, remove the key so it cannot be used.
      const stillThere = await this.prisma.session.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!stillThere) {
        await this.redis.del(key);
        return null;
      }
    }

    return dbSession.user;
  }

  /** Takes the raw cookie value to delete a session. */
  async deleteSession(sessionId: string): Promise<void> {
    await this.deleteById(hashToken(sessionId));
  }

  /**
   * Deletes all sessions for a user (logout from all devices)
   */
  async deleteAllUserSessions(userId: string): Promise<void> {
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      select: { id: true },
    });

    // Delete from Redis
    const redisKeys = sessions.map((s) => `${SESSION_PREFIX}${s.id}`);
    if (redisKeys.length > 0) {
      await this.redis.del(...redisKeys);
    }

    // Delete from DB
    await this.prisma.session.deleteMany({ where: { userId } });

    this.logger.log(`All sessions deleted for user ${userId}`);
  }

  /**
   * Generates a cryptographically secure session ID
   */
  private generateSessionId(): string {
    return randomBytes(32).toString('hex');
  }

  private async deleteById(id: string): Promise<void> {
    await Promise.all([
      this.prisma.session.deleteMany({ where: { id } }),
      this.redis.del(`${SESSION_PREFIX}${id}`),
    ]);
    this.logger.log('Session deleted');
  }
}

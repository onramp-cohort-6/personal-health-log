import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { acceptInvitation } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { SessionService } from './session.service';
import { MAIL_QUEUE, MAIL_JOBS } from '../mail/mail.constants';
import { toUserResponse } from './to-user-response';
import type { MembershipResponse, UserResponse } from '@repo/contracts';
import { hashToken } from './hash-token';

const MAGIC_LINK_EXPIRY_MINUTES = 15;
const LINK_COOLDOWN_SECONDS = 60;
const COOLDOWN_PREFIX = 'link-cooldown:';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  /**
   * Request a magic link for the given email
   * Creates a magic link token and queues an email to be sent. With an
   * invitation token, the link leads back to that invitation after sign-in.
   */
  async requestMagicLink(
    email: string,
    invitationToken?: string,
  ): Promise<{ success: boolean }> {
    const normalized = email.toLowerCase();

    // One request per email per cooldown. This runs before the user lookup,
    // so an email without an account gets the same answer as one with an
    // account. The key holds a hash, so Redis stores no email addresses.
    const key = `${COOLDOWN_PREFIX}${hashToken(normalized)}`;
    const started = await this.redis.set(
      key,
      '1',
      'EX',
      LINK_COOLDOWN_SECONDS,
      'NX',
    );
    if (started !== 'OK') {
      const ttl = await this.redis.ttl(key);
      const retryAfter = ttl > 0 ? ttl : LINK_COOLDOWN_SECONDS;
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `A sign-in link was requested for this email less than a minute ago. Try again in ${retryAfter}s.`,
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
    });

    if (!user) {
      // Don't reveal if user exists - still return success
      this.logger.warn('Magic link requested for an unknown email');
      return { success: true };
    }

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + MAGIC_LINK_EXPIRY_MINUTES * 60 * 1000,
    );

    // Create new magic link
    await this.prisma.magicLink.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
    });

    // Build magic link URL
    const appUrl = process.env.APP_URL;
    const magicLinkUrl =
      `${appUrl}/auth/verify?token=${token}` +
      // Works for days, so it goes behind the #, where no server logs it
      (invitationToken ? `#invitation=${invitationToken}` : '');

    // Queue email
    await this.mailQueue.add(MAIL_JOBS.SEND_MAGIC_LINK, {
      userId: user.id,
      email: user.email,
      magicLink: magicLinkUrl,
      userName: user.name,
    });

    this.logger.log(`Magic link queued for user ${user.id}`);
    return { success: true };
  }

  /**
   * Verify a magic link token and create a session
   * Returns the session ID on success
   */
  async verifyMagicLink(token: string): Promise<{
    sessionId: string;
    user: UserResponse;
  }> {
    // Find the magic link
    const magicLink = await this.prisma.magicLink.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });

    if (!magicLink) {
      throw new NotFoundException('Invalid or expired magic link');
    }

    // Check if already used
    if (magicLink.usedAt) {
      throw new NotFoundException('This magic link has already been used');
    }

    // Check if expired
    if (magicLink.expiresAt < new Date()) {
      throw new NotFoundException('This magic link has expired');
    }

    // Claim the link. The usedAt condition makes this atomic, so two concurrent
    // requests with the same token cannot both create a session.
    const claimed = await this.prisma.magicLink.updateMany({
      where: { id: magicLink.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (claimed.count === 0) {
      throw new NotFoundException('This magic link has already been used');
    }

    // Confirm user email if not already confirmed
    const user = magicLink.user.isConfirmed
      ? magicLink.user
      : await this.prisma.user.update({
          where: { id: magicLink.user.id },
          data: { isConfirmed: true },
        });

    // Create session
    const sessionId = await this.sessionService.createSession(magicLink.userId);

    this.logger.log(`User ${magicLink.userId} authenticated via magic link`);

    return {
      sessionId,
      user: toUserResponse(user),
    };
  }

  /**
   * Create an account from an invitation, join its clinic and sign in. Refused
   * when the email already has an account: that person signs in as usual.
   */
  async registerWithInvitation(
    token: string,
    name: string,
  ): Promise<{
    sessionId: string;
    user: UserResponse;
    membership: MembershipResponse;
  }> {
    const { userId, membership } = await acceptInvitation(
      this.prisma,
      hashToken(token),
      { newName: name },
    );
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const sessionId = await this.sessionService.createSession(userId);

    this.logger.log(`User ${userId} registered with an invitation`);
    return { sessionId, user: toUserResponse(user), membership };
  }

  /**
   * Logout user by deleting their session
   */
  async logout(sessionId: string): Promise<void> {
    await this.sessionService.deleteSession(sessionId);
  }
}

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { SessionService } from './session.service';
import { MAIL_QUEUE, MAIL_JOBS } from '../mail/mail.constants';
import { toUserResponse } from './to-user-response';
import type { UserResponse } from '@repo/contracts';
import { hashToken } from './hash-token';

const MAGIC_LINK_EXPIRY_MINUTES = 15;
const LINK_COOLDOWN_SECONDS = 60;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
  ) {}

  /**
   * Request a magic link for the given email
   * Creates a magic link token and queues an email to be sent
   */
  async requestMagicLink(email: string): Promise<{ success: boolean }> {
    // Find user by email
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Don't reveal if user exists - still return success
      this.logger.warn('Magic link requested for an unknown email');
      return { success: true };
    }

    // One new link per user per cooldown. Earlier links stay valid until they
    // expire, so a stranger who knows the email cannot cancel them.
    const recent = await this.prisma.magicLink.findFirst({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(Date.now() - LINK_COOLDOWN_SECONDS * 1000) },
      },
      select: { id: true },
    });
    if (recent) {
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
    const magicLinkUrl = `${appUrl}/auth/verify?token=${token}`;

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
   * Logout user by deleting their session
   */
  async logout(sessionId: string): Promise<void> {
    await this.sessionService.deleteSession(sessionId);
  }
}

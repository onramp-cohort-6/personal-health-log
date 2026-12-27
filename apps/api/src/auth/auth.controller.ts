import {
  Controller,
  Post,
  Get,
  Body,
  Res,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './decorators';
import type { AuthenticatedRequest } from './guards/auth.guard';
import { SameOriginGuard } from './guards/same-origin.guard';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  sessionCookieOptions,
} from './session.constants';
import { toUserResponse } from './to-user-response';
import {
  invitationRegisterRequestSchema,
  magicLinkRequestSchema,
  magicLinkVerifyRequestSchema,
  type InvitationRegisterRequest,
  type InvitationRegisterResponse,
  type LogoutResponse,
  type MagicLinkRequest,
  type MagicLinkResponse,
  type MagicLinkVerifyRequest,
  type MagicLinkVerifyResponse,
  type UserResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { ZodValidationPipe } from '../common/pipes';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(SameOriginGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Post('magic-link')
  @HttpCode(HttpStatus.OK)
  async requestMagicLink(
    @Body(new ZodValidationPipe(magicLinkRequestSchema)) body: MagicLinkRequest,
  ): Promise<MagicLinkResponse> {
    return this.authService.requestMagicLink(body.email, body.invitationToken);
  }

  @Public()
  @UseGuards(SameOriginGuard)
  @Post('magic-link/verify')
  @HttpCode(HttpStatus.OK)
  async verifyMagicLink(
    @Body(new ZodValidationPipe(magicLinkVerifyRequestSchema))
    body: MagicLinkVerifyRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MagicLinkVerifyResponse> {
    const { sessionId, user } = await this.authService.verifyMagicLink(
      body.token,
    );

    await this.startSession(request, response, sessionId);

    return { user };
  }

  /**
   * Creates an account for an invited person and signs them in. The limit has
   * room for a clinic where many people join from the same address.
   */
  @Public()
  @UseGuards(SameOriginGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000 } })
  @Post('register/invitation')
  async registerWithInvitation(
    @Body(new ZodValidationPipe(invitationRegisterRequestSchema))
    body: InvitationRegisterRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<InvitationRegisterResponse> {
    const { sessionId, ...result } =
      await this.authService.registerWithInvitation(body.token, body.name);
    await this.startSession(request, response, sessionId);
    return result;
  }

  @UseGuards(SameOriginGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoutResponse> {
    const sessionId = request.sessionId;

    if (sessionId) {
      await this.authService.logout(sessionId);
    }

    // Clear session cookie
    response.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());

    return { success: true };
  }

  @Get('me')
  getCurrentUser(@CurrentUser() user: User): UserResponse {
    return toUserResponse(user);
  }

  /**
   * Sets the session cookie. The new session replaces any session this browser
   * already had. Call it only after the token is accepted, so a rejected link
   * leaves the user signed in.
   */
  private async startSession(
    request: Request,
    response: Response,
    sessionId: string,
  ): Promise<void> {
    const previousSessionId = (
      request.cookies as Record<string, string> | undefined
    )?.[SESSION_COOKIE_NAME];
    if (previousSessionId) {
      await this.authService.logout(previousSessionId);
    }
    response.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...sessionCookieOptions(),
      maxAge: SESSION_TTL_SECONDS * 1000,
    });
  }
}

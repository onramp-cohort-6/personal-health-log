import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  invitationTokenRequestSchema,
  type InvitationPreviewResponse,
  type InvitationTokenRequest,
  type MembershipResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { CurrentUser, Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { InvitationLinksService } from './invitation-links.service';

/** For the invited person. No clinic header: they do not belong to it yet. */
@Controller('invitations')
export class InvitationLinksController {
  constructor(private readonly links: InvitationLinksService) {}

  // A POST although it only reads: the token is a secret, and URLs end up in logs
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(
    @Body(new ZodValidationPipe(invitationTokenRequestSchema))
    { token }: InvitationTokenRequest,
  ): Promise<InvitationPreviewResponse> {
    return this.links.preview(token);
  }

  @Post('accept')
  @HttpCode(HttpStatus.OK)
  accept(
    @Body(new ZodValidationPipe(invitationTokenRequestSchema))
    { token }: InvitationTokenRequest,
    @CurrentUser() user: User,
  ): Promise<MembershipResponse> {
    return this.links.accept(token, user);
  }
}

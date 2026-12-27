import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  invitationCreateRequestSchema,
  type InvitationCreateRequest,
  type InvitationListResponse,
  type InvitationResponse,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { ThrottlePerUser } from '../common/throttle-per-user.decorator';
import { InvitationsService } from './invitations.service';

/** Invitations of the active clinic, for its admins. */
@Controller('invitations')
@ClinicScoped('ADMIN')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Get()
  list(): Promise<InvitationListResponse> {
    return this.invitationsService.list();
  }

  // Each call sends an email, so both routes have a limit
  @UseGuards(ThrottlerGuard)
  @ThrottlePerUser(30)
  @Post()
  create(
    @Body(new ZodValidationPipe(invitationCreateRequestSchema))
    body: InvitationCreateRequest,
  ): Promise<InvitationResponse> {
    return this.invitationsService.create(body);
  }

  @UseGuards(ThrottlerGuard)
  @ThrottlePerUser(30)
  @Post(':id/resend')
  @HttpCode(HttpStatus.OK)
  resend(@Param('id', ParseUUIDPipe) id: string): Promise<InvitationResponse> {
    return this.invitationsService.resend(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.invitationsService.cancel(id);
  }
}

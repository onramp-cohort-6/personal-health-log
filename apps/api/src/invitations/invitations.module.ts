import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { InvitationLinksController } from './invitation-links.controller';
import { InvitationLinksService } from './invitation-links.service';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';

@Module({
  imports: [MailModule],
  providers: [InvitationsService, InvitationLinksService],
  controllers: [InvitationsController, InvitationLinksController],
})
export class InvitationsModule {}

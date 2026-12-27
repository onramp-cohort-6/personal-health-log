import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { MailService } from './mail.service';
import { MAIL_QUEUE, MAIL_JOBS } from './mail.constants';

export interface SendMagicLinkJobData {
  userId: string;
  email: string;
  magicLink: string;
  userName?: string;
}

export interface SendInvitationJobData {
  invitationId: string;
  clinicId: string;
  email: string;
  clinicName: string;
  inviterName: string;
  /** For the reader, such as "doctor and admin" */
  role: string;
  link: string;
}

// Add more job payloads to this union as you add jobs
type MailJobData = SendMagicLinkJobData | SendInvitationJobData;

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly mailService: MailService) {
    super();
  }

  async process(job: Job<MailJobData>): Promise<void> {
    this.logger.log(`Processing job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case MAIL_JOBS.SEND_MAGIC_LINK:
        await this.handleSendMagicLink(job.data as SendMagicLinkJobData);
        break;
      case MAIL_JOBS.SEND_INVITATION:
        await this.handleSendInvitation(job.data as SendInvitationJobData);
        break;
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  private async handleSendMagicLink(data: SendMagicLinkJobData): Promise<void> {
    const { userId, email, magicLink, userName } = data;

    const greeting = userName ? `Hello ${userName},` : 'Hello,';
    const text = `${greeting}\n\nClick the link below to sign in to your account:\n\n${magicLink}\n\nThis link will expire in 15 minutes.\n\nIf you didn't request this link, you can safely ignore this email.`;

    const success = await this.mailService.sendEmail({
      to: email,
      from: 'no-reply@personal-health-log.local',
      subject: 'Sign in to Personal Health Log',
      text,
    });

    if (success) {
      this.logger.log(`Magic link email sent for user ${userId}`);
    } else {
      this.logger.error(`Failed to send magic link email for user ${userId}`);
      throw new Error(`Failed to send magic link email for user ${userId}`);
    }
  }

  private async handleSendInvitation(
    data: SendInvitationJobData,
  ): Promise<void> {
    // Plain text only: the names were typed by people, so they never go in HTML
    const success = await this.mailService.sendEmail({
      to: data.email,
      from: 'no-reply@personal-health-log.local',
      subject: `Join ${data.clinicName} on Personal Health Log`,
      text: `Hello,\n\n${data.inviterName} invites you to join ${data.clinicName} as ${data.role}.\n\nOpen the link below to accept:\n\n${data.link}\n\nThis link works for 7 days. If you don't know this clinic, you can safely ignore this email.`,
    });

    if (!success) {
      // Throwing makes the queue try again
      throw new Error(`Failed to send invitation ${data.invitationId}`);
    }
    this.logger.log(`Invitation ${data.invitationId} sent`);
  }
}

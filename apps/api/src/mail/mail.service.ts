import { Injectable, Logger } from '@nestjs/common';
import { MailpitClient } from 'mailpit-api';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private mailpit: MailpitClient | null = null;
  private readonly isProduction = process.env.NODE_ENV === 'production';

  constructor() {
    // Only initialize Mailpit in non-production environments
    if (!this.isProduction && process.env.MAILPIT_URL) {
      this.mailpit = new MailpitClient(process.env.MAILPIT_URL);
      this.logger.log(
        `Mailpit client initialized with URL: ${process.env.MAILPIT_URL}`,
      );
    } else if (this.isProduction) {
      // No production email provider yet. Refuse to start rather than accept
      // sign-in requests whose emails can never be sent.
      throw new Error(
        'No email provider is configured for production, so sign-in cannot work.',
      );
    } else {
      this.logger.warn(
        'MAILPIT_URL environment variable not set. Email functionality disabled.',
      );
    }
  }

  async sendEmail(params: {
    to: string;
    from: string;
    subject: string;
    text?: string;
    html?: string;
  }): Promise<boolean> {
    try {
      if (!this.mailpit) {
        this.logger.error('No email transport configured, cannot send email');
        return false;
      }

      await this.mailpit.sendMessage({
        To: [{ Email: params.to }],
        From: { Email: params.from || 'no-reply@personal-health-log.local' },
        Subject: params.subject,
        Text: params.text || '',
        HTML: params.html || '',
      });

      this.logger.log(`Email sent: ${params.subject}`);
      return true;
    } catch (error) {
      this.logger.error('Failed to send email:', error);
      return false;
    }
  }
}

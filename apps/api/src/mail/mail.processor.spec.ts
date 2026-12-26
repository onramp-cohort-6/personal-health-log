import type { Job } from 'bullmq';
import { MAIL_JOBS } from './mail.constants';
import { MailProcessor, type SendInvitationJobData } from './mail.processor';
import type { MailService } from './mail.service';

describe('MailProcessor', () => {
  const sendEmail = jest.fn();
  const processor = new MailProcessor({ sendEmail } as unknown as MailService);
  const job = {
    id: '1',
    name: MAIL_JOBS.SEND_INVITATION,
    data: {
      invitationId: 'invitation-1',
      clinicId: 'clinic-1',
      email: 'lina@olive.test',
      clinicName: 'Olive Clinic',
      inviterName: 'Nour',
      role: 'doctor and admin',
      link: 'http://localhost:3000/invite#token=abc',
    },
  } as Job<SendInvitationJobData>;

  beforeEach(() => jest.resetAllMocks());

  it('tells the person who invites them, where, as what, and how to accept', async () => {
    sendEmail.mockResolvedValue(true);
    await processor.process(job);

    const [email] = sendEmail.mock.calls[0] as [Record<string, string>];
    expect(email.to).toBe('lina@olive.test');
    expect(email.subject).toContain('Olive Clinic');
    expect(email.text).toContain(
      'Nour invites you to join Olive Clinic as doctor and admin.',
    );
    expect(email.text).toContain(job.data.link);
    // Names typed by people must never reach an HTML body
    expect(email.html).toBeUndefined();
  });

  it('fails the job when the email could not be sent, so it is retried', async () => {
    sendEmail.mockResolvedValue(false);
    await expect(processor.process(job)).rejects.toThrow('invitation-1');
  });
});

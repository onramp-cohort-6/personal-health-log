import { randomBytes } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import type {
  InvitationCreateRequest,
  InvitationListResponse,
  InvitationResponse,
  Role,
} from '@repo/contracts';
import { Prisma, requireScope } from '@repo/db';
import { hashToken } from '../auth/hash-token';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import { MAIL_JOBS, MAIL_QUEUE } from '../mail/mail.constants';
import type { SendInvitationJobData } from '../mail/mail.processor';

const INVITATION_DAYS = 7;

/** Keeps the list short, and stops a clinic from mailing strangers in bulk. */
const MAX_OPEN_INVITATIONS = 100;

/** One person never gets the same email again and again. */
const RESEND_PAUSE_SECONDS = 60;

/** Never select tokenHash into a response. */
const RESPONSE_FIELDS = {
  id: true,
  email: true,
  roles: true,
  expiresAt: true,
  updatedAt: true, // changes only when the invitation is sent
  invitedBy: { select: { user: { select: { name: true } } } },
} as const;

/** What a clinic's admins do with invitations. Accepting is separate. */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    @Inject(SCOPED_DB) private readonly db: ScopedClient,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
  ) {}

  /** The active clinic's invitations that nobody has accepted, newest first. */
  async list(): Promise<InvitationListResponse> {
    const rows = await this.db.invitation.findMany({
      where: { acceptedAt: null },
      select: RESPONSE_FIELDS,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return { invitations: rows.map(toResponse) };
  }

  /** Invites an email, or replaces the invitation it already has here. */
  async create({
    email,
    roles,
  }: InvitationCreateRequest): Promise<InvitationResponse> {
    await this.refuseIfPointless(email, roles);
    const open = await this.db.invitation.count({
      where: { acceptedAt: null, email: { not: email } },
    });
    if (open >= MAX_OPEN_INVITATIONS) {
      throw new ConflictException(
        `This clinic already has ${MAX_OPEN_INVITATIONS} open invitations. Cancel some first.`,
      );
    }

    const { clinicId, membershipId } = requireScope();
    const { token, ...fresh } = newToken();
    const change = { roles, invitedById: membershipId, ...fresh };
    const invitation = await this.db
      .$transaction(async (tx) => {
        const saved = await tx.invitation.upsert({
          where: { clinicId_email: { clinicId, email } },
          // Someone who accepted once and was removed may be invited again
          update: { ...change, acceptedAt: null },
          create: { clinicId, email, ...change },
          select: RESPONSE_FIELDS,
        });
        await tx.activityEvent.create({
          data: invitationEvent('INVITATION_SENT', saved),
        });
        return saved;
      })
      .catch(refuseDuplicate);
    await this.sendEmail(invitation, token);
    return toResponse(invitation);
  }

  /** Sends the email again with a new link. The old link stops working. */
  async resend(id: string): Promise<InvitationResponse> {
    const { membershipId } = requireScope();
    const justSent = await this.db.invitation.count({
      where: {
        id,
        acceptedAt: null,
        updatedAt: { gt: new Date(Date.now() - RESEND_PAUSE_SECONDS * 1000) },
      },
    });
    if (justSent) {
      throw new HttpException(
        'This invitation was sent less than a minute ago. Wait a moment.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const { token, ...fresh } = newToken();
    // No matching row (another clinic's, or accepted) becomes a 404
    const invitation = await this.db.$transaction(async (tx) => {
      const saved = await tx.invitation.update({
        where: { id, acceptedAt: null },
        data: { invitedById: membershipId, ...fresh },
        select: RESPONSE_FIELDS,
      });
      await tx.activityEvent.create({
        data: invitationEvent('INVITATION_SENT', saved),
      });
      return saved;
    });
    await this.sendEmail(invitation, token);
    return toResponse(invitation);
  }

  /** Withdraws an invitation. Its link stops working. */
  async cancel(id: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const cancelled = await tx.invitation.delete({
        where: { id, acceptedAt: null },
        select: { email: true, roles: true },
      });
      await tx.activityEvent.create({
        data: invitationEvent('INVITATION_CANCELLED', cancelled),
      });
    });
  }

  /** Refuses invitations that could never be accepted or change nothing. */
  private async refuseIfPointless(email: string, roles: Role[]) {
    const member = await this.db.membership.findFirst({
      where: { user: { email } },
      select: { roles: true, removedAt: true },
    });
    if (!member) return;
    // Also for someone who was removed: nobody moves between patient and staff
    if (member.roles.includes('PATIENT') !== roles.includes('PATIENT')) {
      throw new ConflictException(
        'A patient cannot also be staff at the same clinic',
      );
    }
    if (
      !member.removedAt &&
      roles.every((role) => member.roles.includes(role))
    ) {
      throw new ConflictException('This person already has that role here');
    }
  }

  private async sendEmail(
    { id, email, roles }: { id: string; email: string; roles: Role[] },
    token: string,
  ) {
    const { clinicId, membershipId } = requireScope();
    const [clinic, inviter] = await Promise.all([
      this.db.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: { name: true },
      }),
      this.db.membership.findUniqueOrThrow({
        where: { id: membershipId },
        select: { user: { select: { name: true } } },
      }),
    ]);
    const data: SendInvitationJobData = {
      invitationId: id,
      clinicId,
      email,
      clinicName: clinic.name,
      inviterName: inviter.user.name,
      role: roles.map((role) => role.toLowerCase()).join(' and '),
      // Behind the #, which browsers do not send, so no server logs the token
      link: `${process.env.APP_URL}/invite#token=${token}`,
    };
    try {
      await this.mailQueue.add(MAIL_JOBS.SEND_INVITATION, data, {
        // The queue skips a job whose ID it already holds. With the hash in
        // the ID, sending again always goes out with the newest link.
        jobId: `invitation-${id}-${hashToken(token).slice(0, 12)}`,
      });
    } catch (error) {
      // The invitation is saved, so the admin can press "Send again"
      this.logger.error(`Could not queue invitation ${id}`, error);
    }
  }
}

/** What the clinic's record says about an invitation. */
function invitationEvent(
  action: 'INVITATION_SENT' | 'INVITATION_CANCELLED',
  { email, roles }: { email: string; roles: Role[] },
) {
  const { clinicId, membershipId } = requireScope();
  return { clinicId, actorId: membershipId, action, email, roles };
}

/** Two admins invited the same email at the same moment: the first one wins. */
function refuseDuplicate(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException('This person was invited a moment ago');
  }
  throw error;
}

/** A new secret for a link: the token goes in the email, its hash in the row. */
function newToken() {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
  };
}

function toResponse(
  row: Pick<InvitationResponse, 'id' | 'email' | 'roles'> & {
    expiresAt: Date;
    updatedAt: Date;
    invitedBy: { user: { name: string } };
  },
): InvitationResponse {
  const { updatedAt, invitedBy, ...rest } = row;
  return {
    ...rest,
    invitedBy: invitedBy.user.name,
    sentAt: updatedAt,
    expired: row.expiresAt <= new Date(),
  };
}

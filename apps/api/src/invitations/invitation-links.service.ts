import { Injectable, Logger } from '@nestjs/common';
import type {
  InvitationPreviewResponse,
  MembershipResponse,
} from '@repo/contracts';
import { acceptInvitation, previewInvitation, type User } from '@repo/db';
import { hashToken } from '../auth/hash-token';
import { PrismaService } from '../database/prisma.service';

/**
 * What the invited person does with the link. They do not belong to the clinic
 * yet, so there is no scope; the functions from `tenancy/` do the work.
 */
@Injectable()
export class InvitationLinksService {
  private readonly logger = new Logger(InvitationLinksService.name);

  constructor(private readonly prisma: PrismaService) {}

  preview(token: string): Promise<InvitationPreviewResponse> {
    return previewInvitation(this.prisma, hashToken(token));
  }

  /** Joins the clinic as the signed-in user, whose email must be the invited one. */
  async accept(token: string, user: User): Promise<MembershipResponse> {
    const { membership } = await acceptInvitation(
      this.prisma,
      hashToken(token),
      { user },
    );
    this.logger.log(`User ${user.id} joined clinic ${membership.clinic.id}`);
    return membership;
  }
}

import { Injectable } from '@nestjs/common';
import { listActiveMemberships } from '@repo/db';
import type { MembershipListResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class ClinicsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The clinics the user can act in. Runs before a clinic is chosen. */
  async listMine(userId: string): Promise<MembershipListResponse> {
    const memberships = await listActiveMemberships(this.prisma, userId);
    return { memberships };
  }
}

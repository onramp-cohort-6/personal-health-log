import { Inject, Injectable } from '@nestjs/common';
import type { MemberListQuery, MemberListResponse } from '@repo/contracts';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

@Injectable()
export class MembersService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  /**
   * One page of the active clinic's active members: admins, then doctors, then
   * patients, and the oldest first within each.
   */
  async list({ cursor, limit }: MemberListQuery): Promise<MemberListResponse> {
    const where = { removedAt: null };
    const total = await this.db.membership.count({ where });
    // One row more than the page tells whether another page follows
    const rows = await this.db.membership.findMany({
      where,
      select: {
        id: true,
        roles: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
      // The database orders roles as the enum does: PATIENT, DOCTOR, ADMIN
      orderBy: [{ roles: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    const page = rows.slice(0, limit);

    return {
      members: page.map(({ id, roles, createdAt, user }) => ({
        id,
        name: user.name,
        email: user.email,
        roles,
        joinedAt: createdAt,
      })),
      total,
      nextCursor: rows.length > limit ? page[page.length - 1]!.id : null,
    };
  }
}

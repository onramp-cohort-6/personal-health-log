import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AssignmentListResponse,
  AssignmentUpdateRequest,
} from '@repo/contracts';
import { requireScope } from '@repo/db';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

/**
 * Which doctors look after which patients, from either side: for a patient the
 * others are doctors, for a doctor they are patients.
 */
@Injectable()
export class AssignmentsService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  /** Everyone this member can be assigned to, and who is assigned already. */
  async list(memberId: string): Promise<AssignmentListResponse> {
    const side = await this.sideOf(memberId);
    const [others, assignments] = await Promise.all([
      this.db.membership.findMany({
        where: { removedAt: null, roles: { has: side.otherRole } },
        select: { id: true, user: { select: { name: true } } },
        orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
      }),
      this.db.careAssignment.findMany({
        where: side.own,
        select: { doctorId: true, patientId: true },
      }),
    ]);
    const assigned = new Set(assignments.map((row) => row[side.otherField]));
    return {
      options: others.map(({ id, user }) => ({
        id,
        name: user.name,
        assigned: assigned.has(id),
      })),
    };
  }

  /** Adds and ends assignments. Anything already so is left as it is. */
  async update(
    memberId: string,
    { add, remove }: AssignmentUpdateRequest,
  ): Promise<AssignmentListResponse> {
    const side = await this.sideOf(memberId);
    const ids = [...new Set(add)];
    const valid = await this.db.membership.count({
      where: {
        id: { in: ids },
        removedAt: null,
        roles: { has: side.otherRole },
      },
    });
    if (valid !== ids.length) {
      throw new BadRequestException(
        'An assignment needs one doctor and one patient of this clinic',
      );
    }

    const { clinicId, membershipId } = requireScope();
    await this.db.$transaction(async (tx) => {
      const pair = { doctorId: true, patientId: true };
      const where = { ...side.own, [side.otherField]: { in: remove } };
      const ended = await tx.careAssignment.findMany({ where, select: pair });
      await tx.careAssignment.deleteMany({ where });
      // Returns only the new ones, so the record has no change that was none
      const started = await tx.careAssignment.createManyAndReturn({
        data: ids.map((id) => ({ clinicId, ...side.pair(id) })),
        skipDuplicates: true,
        select: pair,
      });
      const event = { clinicId, actorId: membershipId };
      await tx.activityEvent.createMany({
        data: [
          ...ended.map((row) => ({
            ...event,
            ...row,
            action: 'DOCTOR_UNASSIGNED' as const,
          })),
          ...started.map((row) => ({
            ...event,
            ...row,
            action: 'DOCTOR_ASSIGNED' as const,
          })),
        ],
      });
    });
    return this.list(memberId);
  }

  /** Whether this member is the doctor or the patient of their assignments. */
  private async sideOf(memberId: string) {
    const member = await this.db.membership.findFirst({
      where: { id: memberId, removedAt: null },
      select: { roles: true },
    });
    if (!member) throw new NotFoundException('Member not found');

    if (member.roles.includes('PATIENT')) {
      return {
        otherRole: 'DOCTOR',
        otherField: 'doctorId',
        own: { patientId: memberId },
        pair: (id: string) => ({ patientId: memberId, doctorId: id }),
      } as const;
    }
    if (member.roles.includes('DOCTOR')) {
      return {
        otherRole: 'PATIENT',
        otherField: 'patientId',
        own: { doctorId: memberId },
        pair: (id: string) => ({ doctorId: memberId, patientId: id }),
      } as const;
    }
    throw new BadRequestException('Only doctors and patients are assigned');
  }
}

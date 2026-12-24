import { Inject, Injectable } from '@nestjs/common';
import { requireScope } from '@repo/db';
import type { PatientListResponse } from '@repo/contracts';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

@Injectable()
export class PatientsService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  /**
   * The calling doctor's active patients in the active clinic. The scoped
   * client limits rows to the clinic; this method limits them to the doctor.
   */
  async listMine(): Promise<PatientListResponse> {
    const { membershipId } = requireScope();

    const assignments = await this.db.careAssignment.findMany({
      where: { doctorId: membershipId, patient: { removedAt: null } },
      select: {
        createdAt: true,
        patient: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { patient: { user: { name: 'asc' } } },
    });

    return {
      patients: assignments.map((a) => ({
        id: a.patient.id,
        name: a.patient.user.name,
        assignedAt: a.createdAt,
      })),
    };
  }
}

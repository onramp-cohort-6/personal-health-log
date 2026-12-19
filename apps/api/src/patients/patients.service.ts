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
        sharesEntries: true,
        patient: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { patient: { user: { name: 'asc' } } },
    });

    // The scoped client returns only entries this doctor may see, so the
    // newest one per patient is the latest shared entry.
    const latest = await this.db.entry.groupBy({
      by: ['patientId'],
      where: { patientId: { in: assignments.map((a) => a.patient.id) } },
      _max: { occurredAt: true },
    });
    const latestByPatient = new Map(
      latest.map((row) => [row.patientId, row._max.occurredAt]),
    );

    return {
      patients: assignments.map((a) => ({
        id: a.patient.id,
        name: a.patient.user.name,
        assignedAt: a.createdAt,
        sharesEntries: a.sharesEntries,
        latestSharedEntryAt: latestByPatient.get(a.patient.id) ?? null,
      })),
    };
  }
}

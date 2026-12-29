import { Inject, Injectable } from '@nestjs/common';
import type { SymptomListResponse } from '@repo/contracts';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

@Injectable()
export class SymptomsService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  async list(): Promise<SymptomListResponse> {
    const rows = await this.db.symptom.findMany({
      select: { id: true, name: true, clinicId: true },
      orderBy: { name: 'asc' },
    });
    const library = rows.filter((row) => row.clinicId === null);
    const own = rows.filter((row) => row.clinicId !== null);
    return {
      symptoms: [...library, ...own].map((row) => ({
        id: row.id,
        name: row.name,
        library: row.clinicId === null,
      })),
    };
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { EntryListResponse } from '@repo/contracts';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

const entrySelect = {
  id: true,
  patientId: true,
  occurredAt: true,
  note: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class EntriesService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  /** The calling patient's entries in the active clinic; the scoped client applies the rules. */
  async list(): Promise<EntryListResponse> {
    const entries = await this.db.entry.findMany({
      select: entrySelect,
      orderBy: { occurredAt: 'desc' },
    });
    return { entries };
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { EntryListResponse, EntryResponse } from '@repo/contracts';
import { dateFromDay, dayFromDate } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

const entrySelect = {
  id: true,
  patientId: true,
  occurredAt: true,
  localDate: true,
  timeZone: true,
  mood: true,
  note: true,
  createdAt: true,
  updatedAt: true,
};

type EntryRow = {
  id: string;
  patientId: string;
  occurredAt: Date;
  localDate: Date;
  timeZone: string;
  mood: number | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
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
    return { entries: await this.withSymptoms(entries) };
  }

  async listDay(localDate: string): Promise<EntryResponse[]> {
    const entries = await this.db.entry.findMany({
      where: { localDate: dateFromDay(localDate) },
      select: entrySelect,
      orderBy: { occurredAt: 'desc' },
    });
    return this.withSymptoms(entries);
  }

  private async withSymptoms(entries: EntryRow[]): Promise<EntryResponse[]> {
    if (entries.length === 0) return [];
    const links = await this.db.entrySymptom.findMany({
      where: { entryId: { in: entries.map((entry) => entry.id) } },
      select: { entryId: true, symptomId: true, severity: true },
    });
    const names = await this.db.symptom.findMany({
      where: { id: { in: [...new Set(links.map((link) => link.symptomId))] } },
      select: { id: true, name: true },
    });
    const nameOf = new Map(names.map((row) => [row.id, row.name]));
    return entries.map((entry) => ({
      ...entry,
      localDate: dayFromDate(entry.localDate),
      symptoms: links
        .filter((link) => link.entryId === entry.id)
        .map((link) => ({
          symptomId: link.symptomId,
          name: nameOf.get(link.symptomId) ?? '',
          severity: link.severity,
        })),
    }));
  }
}

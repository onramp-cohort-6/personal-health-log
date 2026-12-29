import { Inject, Injectable } from '@nestjs/common';
import {
  MOOD_NAMES,
  type DiarySearchRequest,
  type DiarySearchResponse,
  type EntryResponse,
} from '@repo/contracts';
import { escapeLike } from '../common';
import { dayFromDate } from '../common';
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
export class DiarySearchService {
  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  async search(body: DiarySearchRequest): Promise<DiarySearchResponse> {
    const words = body.words.split(/\s+/).filter(Boolean);
    let ids: Set<string> | null = null;
    for (const word of words) {
      const matched = await this.idsForWord(word);
      if (ids) {
        for (const id of ids) {
          if (!matched.has(id)) ids.delete(id);
        }
      } else {
        ids = matched;
      }
      if (ids.size === 0) return { entries: [], nextCursor: null };
    }

    const rows = await this.db.entry.findMany({
      where: { id: { in: [...(ids ?? [])] } },
      select: entrySelect,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    });
    const start = body.cursor
      ? rows.findIndex((row) => row.id === body.cursor) + 1
      : 0;
    const page = rows.slice(
      Math.max(start, 0),
      Math.max(start, 0) + body.limit,
    );
    const last = page[page.length - 1];
    const more = Math.max(start, 0) + page.length < rows.length;
    return {
      entries: await this.withSymptoms(page),
      nextCursor: more && last ? last.id : null,
    };
  }

  /** Entry IDs whose note, a symptom name, or a mood name contains the word. */
  private async idsForWord(word: string): Promise<Set<string>> {
    const ids = new Set<string>();
    const pattern = escapeLike(word);
    const notes = await this.db.entry.findMany({
      where: { note: { contains: pattern, mode: 'insensitive' } },
      select: { id: true },
    });
    for (const row of notes) ids.add(row.id);

    const moods = MOOD_NAMES.flatMap((name, index) =>
      name.toLowerCase().includes(word.toLowerCase()) ? [index + 1] : [],
    );
    if (moods.length > 0) {
      const moodRows = await this.db.entry.findMany({
        where: { mood: { in: moods } },
        select: { id: true },
      });
      for (const row of moodRows) ids.add(row.id);
    }

    const symptoms = await this.db.symptom.findMany({
      where: { name: { contains: pattern, mode: 'insensitive' } },
      select: { id: true },
    });
    if (symptoms.length > 0) {
      const links = await this.db.entrySymptom.findMany({
        where: { symptomId: { in: symptoms.map((row) => row.id) } },
        select: { entryId: true },
      });
      for (const link of links) ids.add(link.entryId);
    }
    return ids;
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

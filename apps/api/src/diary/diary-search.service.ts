import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  MOOD_NAMES,
  type DiarySearchRequest,
  type DiarySearchResponse,
  type EntryResponse,
} from '@repo/contracts';
import { dayFromDate, escapeLike } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

const CHANGED = 'The results have changed. Search again.';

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
    const words = [...new Set(body.words.toLowerCase().split(/\s+/))];
    const rows = await this.db.entry.findMany({
      where: {
        AND: [
          ...(await Promise.all(words.map((word) => this.matches(word)))),
          ...(body.cursor ? [await this.after(body.cursor)] : []),
        ],
      },
      select: entrySelect,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      // One more than the page, to know whether there is a next one
      take: body.limit + 1,
    });
    const page = rows.slice(0, body.limit);
    return {
      entries: await this.withSymptoms(page),
      nextCursor: rows.length > page.length ? page.at(-1)!.id : null,
    };
  }

  /** The note, a symptom name or the mood name contains the word. */
  private async matches(word: string) {
    const contains = {
      contains: escapeLike(word),
      mode: 'insensitive' as const,
    };
    const symptoms = await this.db.symptom.findMany({
      where: { name: contains },
      select: { id: true },
    });
    const links =
      symptoms.length === 0
        ? []
        : await this.db.entrySymptom.findMany({
            where: { symptomId: { in: symptoms.map((row) => row.id) } },
            select: { entryId: true },
          });
    const moods = MOOD_NAMES.flatMap((name, index) =>
      name.toLowerCase().includes(word) ? [index + 1] : [],
    );
    return {
      OR: [
        { note: contains },
        { mood: { in: moods } },
        { id: { in: links.map((link) => link.entryId) } },
      ],
    };
  }

  /** Entries that come after the last one of the previous page. */
  private async after(cursor: string) {
    const last = await this.db.entry.findFirst({
      where: { id: cursor },
      select: { id: true, occurredAt: true },
    });
    if (!last) throw new ConflictException(CHANGED);
    return {
      OR: [
        { occurredAt: { lt: last.occurredAt } },
        { occurredAt: last.occurredAt, id: { lt: last.id } },
      ],
    };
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

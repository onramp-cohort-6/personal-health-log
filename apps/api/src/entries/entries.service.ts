import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  EntryCreateRequest,
  EntryListResponse,
  EntryResponse,
  EntryUpdateRequest,
} from '@repo/contracts';
import { requireScope } from '@repo/db';
import { momentFromDiaryTime } from '@repo/time';
import { dateFromDay, dayFromDate, refuseFuture } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import {
  SymptomsService,
  type ResolvedSymptom,
} from '../symptoms/symptoms.service';

const GONE = 'This no longer exists. Reload the page.';
const EMPTY = 'Add a mood, a note or a symptom.';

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
  constructor(
    @Inject(SCOPED_DB) private readonly db: ScopedClient,
    private readonly symptoms: SymptomsService,
  ) {}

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

  async create(body: EntryCreateRequest): Promise<EntryResponse> {
    const note = emptyToNull(body.note);
    this.refuseEmpty(body.mood, note, body.symptoms);
    const occurredAt = momentFromDiaryTime(
      body.localDate,
      body.time,
      body.timeZone,
    );
    refuseFuture(occurredAt);

    const created = await this.db.$transaction(async (tx) => {
      const db = tx as unknown as ScopedClient;
      const symptoms = await this.symptoms.resolve(body.symptoms, db);
      const { clinicId, membershipId } = requireScope();
      const entry = await db.entry.create({
        data: {
          clinicId,
          patientId: membershipId,
          occurredAt,
          localDate: dateFromDay(body.localDate),
          timeZone: body.timeZone,
          mood: body.mood ?? null,
          note,
        },
        select: entrySelect,
      });
      await this.saveSymptoms(db, entry.id, symptoms);
      return entry;
    });
    return (await this.withSymptoms([created]))[0]!;
  }

  async update(id: string, body: EntryUpdateRequest): Promise<EntryResponse> {
    const existing = await this.db.entry.findFirst({
      where: { id },
      select: entrySelect,
    });
    if (!existing) throw new NotFoundException(GONE);

    const note = emptyToNull(body.note);
    this.refuseEmpty(body.mood, note, body.symptoms);
    const occurredAt = momentFromDiaryTime(
      dayFromDate(existing.localDate),
      body.time,
      existing.timeZone,
    );
    refuseFuture(occurredAt);

    const { updated, previous } = await this.db.$transaction(async (tx) => {
      const db = tx as unknown as ScopedClient;
      // First, because it locks the row: a second edit waits here, and then
      // replaces the whole entry instead of mixing its symptoms with these
      const updated = await db.entry.update({
        where: { id },
        data: { occurredAt, mood: body.mood ?? null, note },
        select: entrySelect,
      });
      const previous = await db.entrySymptom.findMany({
        where: { entryId: id },
        select: { symptomId: true },
      });
      const symptoms = await this.symptoms.resolve(body.symptoms, db);
      await db.entrySymptom.deleteMany({ where: { entryId: id } });
      await this.saveSymptoms(db, id, symptoms);
      return { updated, previous };
    });
    await this.symptoms.dropUnused(previous.map((row) => row.symptomId));
    return (await this.withSymptoms([updated]))[0]!;
  }

  async remove(id: string): Promise<void> {
    const existing = await this.db.entry.findFirst({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException(GONE);
    const previous = await this.db.entrySymptom.findMany({
      where: { entryId: id },
      select: { symptomId: true },
    });
    await this.db.entry.delete({ where: { id } });
    await this.symptoms.dropUnused(previous.map((row) => row.symptomId));
  }

  private refuseEmpty(
    mood: number | null | undefined,
    note: string | null,
    symptoms: unknown[],
  ) {
    if (mood == null && !note && symptoms.length === 0) {
      throw new BadRequestException(EMPTY);
    }
  }

  private async saveSymptoms(
    db: ScopedClient,
    entryId: string,
    symptoms: ResolvedSymptom[],
  ) {
    if (symptoms.length === 0) return;
    const { clinicId, membershipId } = requireScope();
    await db.entrySymptom.createMany({
      data: symptoms.map((symptom) => ({
        clinicId,
        patientId: membershipId,
        entryId,
        symptomId: symptom.id,
        severity: symptom.severity,
      })),
    });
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

function emptyToNull(note: string | null | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { EntrySymptomRequest, SymptomListResponse } from '@repo/contracts';
import { Prisma, requireScope } from '@repo/db';
import { escapeLike } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

const GONE = 'This no longer exists. Reload the page.';

/** Postgres refused to delete a row that another row points to. */
const isStillUsed = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2003';

/** The same name, whatever the capitals and the spaces. */
const nameKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

export interface ResolvedSymptom {
  id: string;
  name: string;
  severity: number;
}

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

  /** Turns chips and typed names into symptom IDs the patient may use. */
  async resolve(
    items: EntrySymptomRequest[],
    db: ScopedClient = this.db,
  ): Promise<ResolvedSymptom[]> {
    const resolved: ResolvedSymptom[] = [];
    for (const item of items) {
      resolved.push(
        'symptomId' in item
          ? await this.byId(db, item.symptomId, item.severity)
          : await this.byName(db, item.name, item.severity),
      );
    }
    const seen = new Set<string>();
    for (const symptom of resolved) {
      if (seen.has(symptom.id)) {
        throw new BadRequestException(`You added ${symptom.name} twice.`);
      }
      seen.add(symptom.id);
    }
    return resolved;
  }

  /** Deletes the patient's own names that no entry uses any more. */
  async dropUnused(ids: string[]): Promise<void> {
    const { membershipId } = requireScope();
    for (const id of new Set(ids)) {
      const used = await this.db.entrySymptom.count({
        where: { symptomId: id },
      });
      if (used > 0) continue;
      try {
        await this.db.symptom.deleteMany({
          where: { id, patientId: membershipId },
        });
      } catch (error) {
        // Another entry started to use the name just now, so it stays. The
        // edit or delete that called this is already saved.
        if (!isStillUsed(error)) throw error;
      }
    }
  }

  private async byId(
    db: ScopedClient,
    id: string,
    severity: number,
  ): Promise<ResolvedSymptom> {
    const row = await db.symptom.findFirst({
      where: { id },
      select: { id: true, name: true },
    });
    if (!row) throw new NotFoundException(GONE);
    return { ...row, severity };
  }

  private async byName(
    db: ScopedClient,
    name: string,
    severity: number,
  ): Promise<ResolvedSymptom> {
    const library = await db.symptom.findFirst({
      where: {
        clinicId: null,
        name: { equals: escapeLike(name), mode: 'insensitive' },
      },
      select: { id: true, name: true },
    });
    if (library) return { ...library, severity };

    // Compared here, because a name saved earlier can have more spaces
    const { clinicId, membershipId } = requireScope();
    const rows = await db.symptom.findMany({
      where: { patientId: membershipId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    const own = rows.find((row) => nameKey(row.name) === nameKey(name));
    if (own) return { ...own, severity };

    const created = await db.symptom.create({
      data: { name, clinicId, patientId: membershipId },
      select: { id: true, name: true },
    });
    return { ...created, severity };
  }
}

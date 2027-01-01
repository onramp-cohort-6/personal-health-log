import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  MedicationCreateRequest,
  MedicationListResponse,
  MedicationResponse,
  MedicationStopRequest,
  MedicationUpdateRequest,
} from '@repo/contracts';
import { requireScope } from '@repo/db';
import { diaryToday } from '@repo/time';
import { dateFromDay, dayFromDate } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import { lockMedication } from './lock-medication';
import {
  decideChange,
  decideStop,
  effectDay,
  hasDuplicateTimes,
  NOT_CURRENT,
} from './medication-versions';

const GONE = 'This no longer exists. Reload the page.';
const SAME_TIME = 'The same time cannot be listed twice.';
const FUTURE_DAY = "This day hasn't happened yet.";
const HAS_DOSES = 'This medication has recorded doses.';

const medicationSelect = {
  id: true,
  patientId: true,
  name: true,
  dose: true,
  instructions: true,
  times: true,
  reason: true,
  startedOn: true,
  endedOn: true,
  replacesId: true,
  createdAt: true,
  updatedAt: true,
};

type MedicationRow = {
  id: string;
  patientId: string;
  name: string;
  dose: string | null;
  instructions: string | null;
  times: string[];
  reason: string | null;
  startedOn: Date;
  endedOn: Date | null;
  replacesId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class MedicationsService {
  private readonly logger = new Logger(MedicationsService.name);

  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  /** The current ones by name, then the stopped ones, last stopped first. */
  async list(): Promise<MedicationListResponse> {
    const rows = await this.db.medication.findMany({
      select: medicationSelect,
    });
    const doses = await this.db.dose.groupBy({ by: ['medicationId'] });
    const recorded = new Set(doses.map((group) => group.medicationId));
    const medications = groupVersions(rows).map((versions) => ({
      versions: versions.map(toResponse),
      canDelete: !versions.some((version) => recorded.has(version.id)),
    }));
    type Listed = (typeof medications)[number];
    // A current one sorts as if it ended after every other
    const end = ({ versions }: Listed) => versions[0]!.endedOn ?? '9999';
    const name = ({ versions }: Listed) => versions[0]!.name;
    return {
      medications: medications.sort(
        (a, b) =>
          end(b).localeCompare(end(a)) || name(a).localeCompare(name(b)),
      ),
    };
  }

  async create(body: MedicationCreateRequest): Promise<MedicationResponse> {
    this.refuseTimes(body.times);
    if (body.localDate > diaryToday(body.timeZone)) {
      throw new BadRequestException(FUTURE_DAY);
    }
    const { clinicId, membershipId } = requireScope();
    const created = await this.db.medication.create({
      data: {
        clinicId,
        patientId: membershipId,
        name: body.name,
        dose: emptyToNull(body.dose),
        instructions: emptyToNull(body.instructions),
        times: sortedTimes(body.times),
        reason: emptyToNull(body.reason),
        startedOn: dateFromDay(body.localDate),
      },
      select: medicationSelect,
    });
    this.logger.log(`Medication ${created.id} saved`);
    return toResponse(created);
  }

  async update(
    id: string,
    body: MedicationUpdateRequest,
  ): Promise<MedicationResponse> {
    this.refuseTimes(body.times);
    const existing = await this.load(id);
    const expected = new Date(body.updatedAt);
    const dose = emptyToNull(body.dose);
    const times = sortedTimes(body.times);
    // The same on every version, unlike the dose and the times
    const shared = {
      name: body.name,
      instructions: emptyToNull(body.instructions),
      reason: emptyToNull(body.reason),
    };

    const saved = await this.db.$transaction(async (tx) => {
      const db = tx as unknown as ScopedClient;
      if (!(await lockMedication(db, { id, updatedAt: expected }))) {
        throw new ConflictException(NOT_CURRENT);
      }
      const versions = await this.chain(db, existing);
      const lastDoseOn = await this.lastDoseOn(db, versions);
      const startedOn = dayFromDate(existing.startedOn);
      const today = diaryToday(body.timeZone);
      const day = effectDay(today, startedOn, lastDoseOn);
      const previous = versions.at(-2) ?? null;
      const decision = decideChange({
        current: this.isCurrent(existing, versions),
        today,
        startedOn,
        lastDoseOn,
        doseOnEffectDay: await this.hasDoseOn(db, id, day),
        previous,
        dose: existing.dose,
        times: existing.times,
        nextDose: dose,
        nextTimes: times,
      });
      if (decision.kind === 'refuse') {
        throw new ConflictException(decision.message);
      }

      if (decision.kind === 'reopen') {
        const removed = await db.medication.deleteMany({
          where: { id, updatedAt: expected, endedOn: null },
        });
        if (removed.count !== 1) throw new ConflictException(NOT_CURRENT);
        await this.writeShared(db, versions, id, shared);
        return db.medication.update({
          where: { id: previous!.id },
          data: { endedOn: null },
          select: medicationSelect,
        });
      }

      if (decision.kind === 'correct' || decision.kind === 'in-place') {
        const locked = await db.medication.updateMany({
          where: { id, updatedAt: expected, endedOn: null },
          data: {
            ...shared,
            dose: decision.kind === 'in-place' ? dose : existing.dose,
            times: decision.kind === 'in-place' ? times : existing.times,
          },
        });
        if (locked.count !== 1) throw new ConflictException(NOT_CURRENT);
        await this.writeShared(db, versions, id, shared);
        return db.medication.findFirstOrThrow({
          where: { id },
          select: medicationSelect,
        });
      }

      const oldEndsOn =
        decision.kind === 'crossover'
          ? decision.newStartsOn
          : decision.oldEndsOn;
      const locked = await db.medication.updateMany({
        where: { id, updatedAt: expected, endedOn: null },
        data: { endedOn: dateFromDay(oldEndsOn) },
      });
      if (locked.count !== 1) throw new ConflictException(NOT_CURRENT);
      await this.writeShared(db, versions, id, shared);
      const { clinicId, membershipId } = requireScope();
      return db.medication.create({
        data: {
          clinicId,
          patientId: membershipId,
          ...shared,
          dose,
          times,
          startedOn: dateFromDay(decision.newStartsOn),
          replacesId: id,
        },
        select: medicationSelect,
      });
    });
    this.logger.log(`Medication ${saved.id} saved`);
    return toResponse(saved);
  }

  async stop(id: string, body: MedicationStopRequest): Promise<void> {
    const existing = await this.load(id);
    await this.db.$transaction(async (tx) => {
      const db = tx as unknown as ScopedClient;
      if (!(await lockMedication(db, existing))) {
        throw new ConflictException(NOT_CURRENT);
      }
      const versions = await this.chain(db, existing);
      const decision = decideStop({
        current: this.isCurrent(existing, versions),
        today: diaryToday(body.timeZone),
        startedOn: dayFromDate(existing.startedOn),
        lastDoseOn: await this.lastDoseOn(db, versions),
        versionHasDose: await this.versionHasDose(db, id),
      });
      if (decision.kind === 'refuse') {
        throw new ConflictException(decision.message);
      }

      if (decision.kind === 'delete') {
        const locked = await db.medication.deleteMany({
          where: { id, endedOn: null },
        });
        if (locked.count !== 1) throw new ConflictException(NOT_CURRENT);
        return;
      }
      const locked = await db.medication.updateMany({
        where: { id, endedOn: null },
        data: { endedOn: dateFromDay(decision.endedOn) },
      });
      if (locked.count !== 1) throw new ConflictException(NOT_CURRENT);
    });
    this.logger.log(`Medication ${id} stopped`);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.load(id);
    const versions = await this.chain(this.db, existing);
    const dose = await this.db.dose.findFirst({
      where: { medicationId: { in: versions.map((row) => row.id) } },
      select: { id: true },
    });
    if (dose) throw new ConflictException(HAS_DOSES);

    await this.db.$transaction(async (tx) => {
      const db = tx as unknown as ScopedClient;
      for (const row of [...versions].reverse()) {
        await db.medication.delete({ where: { id: row.id } });
      }
    });
    this.logger.log(`Medication ${id} deleted`);
  }

  private refuseTimes(times: string[]) {
    if (hasDuplicateTimes(times)) throw new BadRequestException(SAME_TIME);
  }

  private async load(id: string): Promise<MedicationRow> {
    const row = await this.db.medication.findFirst({
      where: { id },
      select: medicationSelect,
    });
    if (!row) throw new NotFoundException(GONE);
    return row;
  }

  private async chain(
    db: ScopedClient,
    start: MedicationRow,
  ): Promise<MedicationRow[]> {
    let oldest = start;
    while (oldest.replacesId) {
      oldest = await db.medication.findFirstOrThrow({
        where: { id: oldest.replacesId },
        select: medicationSelect,
      });
    }
    const versions = [oldest];
    let current = oldest;
    while (true) {
      const next = await db.medication.findFirst({
        where: { replacesId: current.id },
        select: medicationSelect,
      });
      if (!next) break;
      versions.push(next);
      current = next;
    }
    return versions;
  }

  private isCurrent(row: MedicationRow, versions: MedicationRow[]): boolean {
    const last = versions[versions.length - 1]!;
    return last.id === row.id && row.endedOn === null;
  }

  private async lastDoseOn(
    db: ScopedClient,
    versions: MedicationRow[],
  ): Promise<string | null> {
    const dose = await db.dose.findFirst({
      where: { medicationId: { in: versions.map((row) => row.id) } },
      orderBy: { localDate: 'desc' },
      select: { localDate: true },
    });
    return dose ? dayFromDate(dose.localDate) : null;
  }

  private async hasDoseOn(
    db: ScopedClient,
    medicationId: string,
    day: string,
  ): Promise<boolean> {
    const dose = await db.dose.findFirst({
      where: { medicationId, localDate: dateFromDay(day) },
      select: { id: true },
    });
    return dose !== null;
  }

  private async versionHasDose(
    db: ScopedClient,
    medicationId: string,
  ): Promise<boolean> {
    const dose = await db.dose.findFirst({
      where: { medicationId },
      select: { id: true },
    });
    return dose !== null;
  }

  private async writeShared(
    db: ScopedClient,
    versions: MedicationRow[],
    exceptId: string,
    shared: Pick<MedicationRow, 'name' | 'instructions' | 'reason'>,
  ) {
    const ids = versions.map((row) => row.id).filter((id) => id !== exceptId);
    if (ids.length === 0) return;
    await db.medication.updateMany({
      where: { id: { in: ids } },
      data: shared,
    });
  }
}

/** The versions of each medication together, newest first. */
function groupVersions(rows: MedicationRow[]): MedicationRow[][] {
  const older = new Map(rows.map((row) => [row.id, row]));
  const replaced = new Set(rows.map((row) => row.replacesId));
  return rows
    .filter((row) => !replaced.has(row.id))
    .map((newest) => {
      const versions = [newest];
      let next = newest.replacesId && older.get(newest.replacesId);
      while (next) {
        versions.push(next);
        next = next.replacesId && older.get(next.replacesId);
      }
      return versions;
    });
}

function toResponse(row: MedicationRow): MedicationResponse {
  return {
    ...row,
    startedOn: dayFromDate(row.startedOn),
    endedOn: row.endedOn ? dayFromDate(row.endedOn) : null,
  };
}

function emptyToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function sortedTimes(times: string[]): string[] {
  return [...times].sort();
}

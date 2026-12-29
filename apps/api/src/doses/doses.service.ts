import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  DoseDueRequest,
  DoseResponse,
  DoseUpdateRequest,
  DoseWhenNeededRequest,
  DueDose,
  WhenNeededDose,
} from '@repo/contracts';
import { requireScope } from '@repo/db';
import { diaryToday, momentFromDoseTime } from '@repo/time';
import { dateFromDay, dayFromDate, refuseFuture } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import { dosesForDay, offersDue, offersWhenNeeded } from '../diary/due-doses';

const GONE = 'This no longer exists. Reload the page.';
const NOT_ON_LIST = 'This dose is no longer on the list. Reload the page.';
const OTHER_ANSWER =
  'This dose already has a different answer. Reload the page.';
const NEED_TIME = 'Enter the time the dose was taken.';
const SKIP_WHEN_NEEDED = 'A when-needed dose cannot be skipped.';
const FUTURE_DAY = "This day hasn't happened yet.";

const medicationSelect = {
  id: true,
  name: true,
  dose: true,
  times: true,
  reason: true,
  startedOn: true,
  endedOn: true,
  replacesId: true,
  createdAt: true,
  updatedAt: true,
};

const doseSelect = {
  id: true,
  patientId: true,
  medicationId: true,
  localDate: true,
  scheduledTime: true,
  status: true,
  takenAt: true,
  timeZone: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class DosesService {
  private readonly logger = new Logger(DosesService.name);

  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  async listDay(
    date: string,
    timeZone: string,
  ): Promise<{ due: DueDose[]; whenNeeded: WhenNeededDose[] }> {
    const medications = await this.db.medication.findMany({
      select: medicationSelect,
    });
    const doses = await this.db.dose.findMany({
      where: { localDate: dateFromDay(date) },
      select: doseSelect,
    });
    const any = await this.db.dose.findMany({
      select: { medicationId: true },
    });
    return dosesForDay({
      date,
      today: diaryToday(timeZone),
      timeZone,
      medications,
      doses,
      dosesOnAnyDay: new Set(any.map((row) => row.medicationId)),
    });
  }

  async recordDue(
    medicationId: string,
    body: DoseDueRequest,
  ): Promise<DoseResponse> {
    this.refuseFutureDay(body.localDate, body.timeZone);
    const takenAt = this.takenAt(
      body.localDate,
      body.timeZone,
      body.status,
      body.time,
      body.nextMorning,
    );
    const existing = await this.db.dose.findFirst({
      where: {
        medicationId,
        localDate: dateFromDay(body.localDate),
        scheduledTime: body.scheduledTime,
      },
      select: doseSelect,
    });
    if (existing) {
      if (existing.status === body.status) return toResponse(existing);
      throw new ConflictException(OTHER_ANSWER);
    }

    const day = await this.listDay(body.localDate, body.timeZone);
    if (!offersDue(day.due, medicationId, body.scheduledTime)) {
      throw new ConflictException(NOT_ON_LIST);
    }

    const { clinicId, membershipId } = requireScope();
    const created = await this.db.dose.create({
      data: {
        clinicId,
        patientId: membershipId,
        medicationId,
        localDate: dateFromDay(body.localDate),
        scheduledTime: body.scheduledTime,
        status: body.status,
        takenAt,
        timeZone: body.timeZone,
      },
      select: doseSelect,
    });
    this.logger.log(`Dose ${created.id} saved`);
    return toResponse(created);
  }

  async recordWhenNeeded(
    medicationId: string,
    body: DoseWhenNeededRequest,
  ): Promise<DoseResponse> {
    this.refuseFutureDay(body.localDate, body.timeZone);
    const takenAt = momentFromDoseTime(
      body.localDate,
      body.time,
      body.timeZone,
      body.nextMorning,
    );
    refuseFuture(takenAt);

    const day = await this.listDay(body.localDate, body.timeZone);
    if (!offersWhenNeeded(day.whenNeeded, medicationId)) {
      throw new ConflictException(NOT_ON_LIST);
    }

    const { clinicId, membershipId } = requireScope();
    const created = await this.db.dose.create({
      data: {
        clinicId,
        patientId: membershipId,
        medicationId,
        localDate: dateFromDay(body.localDate),
        scheduledTime: null,
        status: 'TAKEN',
        takenAt,
        timeZone: body.timeZone,
      },
      select: doseSelect,
    });
    this.logger.log(`Dose ${created.id} saved`);
    return toResponse(created);
  }

  async update(id: string, body: DoseUpdateRequest): Promise<DoseResponse> {
    const existing = await this.load(id);
    if (existing.scheduledTime === null && body.status === 'SKIPPED') {
      throw new BadRequestException(SKIP_WHEN_NEEDED);
    }
    const localDate = dayFromDate(existing.localDate);
    const takenAt = this.takenAt(
      localDate,
      existing.timeZone,
      body.status,
      body.time,
      body.nextMorning,
    );
    const updated = await this.db.dose.update({
      where: { id },
      data: { status: body.status, takenAt, timeZone: body.timeZone },
      select: doseSelect,
    });
    this.logger.log(`Dose ${updated.id} saved`);
    return toResponse(updated);
  }

  async remove(id: string): Promise<void> {
    await this.load(id);
    await this.db.dose.delete({ where: { id } });
    this.logger.log(`Dose ${id} deleted`);
  }

  private takenAt(
    localDate: string,
    timeZone: string,
    status: 'TAKEN' | 'SKIPPED',
    time: string | undefined,
    nextMorning: boolean | undefined,
  ): Date | null {
    if (status === 'SKIPPED') return null;
    if (!time) throw new BadRequestException(NEED_TIME);
    const takenAt = momentFromDoseTime(localDate, time, timeZone, nextMorning);
    refuseFuture(takenAt);
    return takenAt;
  }

  private refuseFutureDay(localDate: string, timeZone: string) {
    if (localDate > diaryToday(timeZone)) {
      throw new BadRequestException(FUTURE_DAY);
    }
  }

  private async load(id: string) {
    const row = await this.db.dose.findFirst({
      where: { id },
      select: doseSelect,
    });
    if (!row) throw new NotFoundException(GONE);
    return row;
  }
}

function toResponse(row: {
  id: string;
  patientId: string;
  medicationId: string;
  localDate: Date;
  scheduledTime: string | null;
  status: 'TAKEN' | 'SKIPPED';
  takenAt: Date | null;
  timeZone: string;
  createdAt: Date;
  updatedAt: Date;
}): DoseResponse {
  return {
    ...row,
    localDate: dayFromDate(row.localDate),
  };
}

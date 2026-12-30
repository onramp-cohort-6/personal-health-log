import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  SleepCreateRequest,
  SleepResponse,
  SleepUpdateRequest,
} from '@repo/contracts';
import { requireScope } from '@repo/db';
import { localFromMoment, sleepPeriod } from '@repo/time';
import { dateFromDay, dayFromDate, refuseFuture } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';

const GONE = 'This no longer exists. Reload the page.';

const sleepSelect = {
  id: true,
  patientId: true,
  bedAt: true,
  wokeAt: true,
  localDate: true,
  timeZone: true,
  createdAt: true,
  updatedAt: true,
};

type SleepRow = {
  id: string;
  patientId: string;
  bedAt: Date;
  wokeAt: Date;
  localDate: Date;
  timeZone: string;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class SleepService {
  private readonly logger = new Logger(SleepService.name);

  constructor(@Inject(SCOPED_DB) private readonly db: ScopedClient) {}

  async listDay(localDate: string): Promise<SleepResponse[]> {
    const rows = await this.db.sleepRecord.findMany({
      where: { localDate: dateFromDay(localDate) },
      select: sleepSelect,
      orderBy: { bedAt: 'asc' },
    });
    return rows.map(toResponse);
  }

  async create(body: SleepCreateRequest): Promise<SleepResponse> {
    const period = this.readPeriod(
      body.localDate,
      body.bedTime,
      body.wokeTime,
      body.timeZone,
    );
    await this.refuseOverlap(period.bedAt, period.wokeAt);
    const { clinicId, membershipId } = requireScope();
    const created = await this.db.sleepRecord.create({
      data: {
        clinicId,
        patientId: membershipId,
        bedAt: period.bedAt,
        wokeAt: period.wokeAt,
        localDate: dateFromDay(body.localDate),
        timeZone: body.timeZone,
      },
      select: sleepSelect,
    });
    this.logger.log(`Sleep ${created.id} saved`);
    return toResponse(created);
  }

  async update(id: string, body: SleepUpdateRequest): Promise<SleepResponse> {
    const existing = await this.db.sleepRecord.findFirst({
      where: { id },
      select: sleepSelect,
    });
    if (!existing) throw new NotFoundException(GONE);

    const period = this.readPeriod(
      dayFromDate(existing.localDate),
      body.bedTime,
      body.wokeTime,
      existing.timeZone,
    );
    await this.refuseOverlap(period.bedAt, period.wokeAt, id);
    const updated = await this.db.sleepRecord.update({
      where: { id },
      data: { bedAt: period.bedAt, wokeAt: period.wokeAt },
      select: sleepSelect,
    });
    this.logger.log(`Sleep ${updated.id} saved`);
    return toResponse(updated);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.db.sleepRecord.findFirst({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException(GONE);
    await this.db.sleepRecord.delete({ where: { id } });
    this.logger.log(`Sleep ${id} deleted`);
  }

  private readPeriod(
    wakeDate: string,
    bedTime: string,
    wokeTime: string,
    timeZone: string,
  ) {
    const result = sleepPeriod(wakeDate, bedTime, wokeTime, timeZone);
    if (!result.ok) throw new BadRequestException(result.message);
    refuseFuture(result.period.wokeAt);
    return result.period;
  }

  private async refuseOverlap(bedAt: Date, wokeAt: Date, exceptId?: string) {
    const clash = await this.db.sleepRecord.findFirst({
      where: {
        ...(exceptId && { id: { not: exceptId } }),
        bedAt: { lt: wokeAt },
        wokeAt: { gt: bedAt },
      },
      select: { bedAt: true, wokeAt: true, timeZone: true },
    });
    if (!clash) return;
    throw new ConflictException(overlapMessage(clash));
  }
}

function toResponse(row: SleepRow): SleepResponse {
  return { ...row, localDate: dayFromDate(row.localDate) };
}

function overlapMessage(clash: {
  bedAt: Date;
  wokeAt: Date;
  timeZone: string;
}): string {
  const bed = localFromMoment(clash.bedAt, clash.timeZone);
  const woke = localFromMoment(clash.wokeAt, clash.timeZone);
  if (bed.date === woke.date) {
    return `This overlaps sleep from ${bed.time} to ${woke.time}.`;
  }
  return `This overlaps sleep from ${bed.time} to ${woke.time} the next morning.`;
}

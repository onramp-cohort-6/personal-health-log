import { Inject, Injectable } from '@nestjs/common';
import type { DueDose, WhenNeededDose } from '@repo/contracts';
import { diaryToday } from '@repo/time';
import { dateFromDay } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import { dosesForDay } from '../diary/due-doses';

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
  medicationId: true,
  localDate: true,
  scheduledTime: true,
  status: true,
  takenAt: true,
  timeZone: true,
};

@Injectable()
export class DosesService {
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
}

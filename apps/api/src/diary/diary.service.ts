import { Injectable } from '@nestjs/common';
import type { DiaryDayResponse } from '@repo/contracts';
import { DosesService } from '../doses/doses.service';
import { EntriesService } from '../entries/entries.service';
import { SleepService } from '../sleep/sleep.service';

@Injectable()
export class DiaryService {
  constructor(
    private readonly entries: EntriesService,
    private readonly sleep: SleepService,
    private readonly doses: DosesService,
  ) {}

  async day(date: string, timeZone: string): Promise<DiaryDayResponse> {
    const doses = await this.doses.listDay(date, timeZone);
    return {
      date,
      entries: await this.entries.listDay(date),
      sleep: await this.sleep.listDay(date),
      due: doses.due,
      whenNeeded: doses.whenNeeded,
    };
  }
}

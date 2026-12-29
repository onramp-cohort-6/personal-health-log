import { Injectable } from '@nestjs/common';
import type { DiaryDayResponse } from '@repo/contracts';
import { EntriesService } from '../entries/entries.service';
import { SleepService } from '../sleep/sleep.service';

@Injectable()
export class DiaryService {
  constructor(
    private readonly entries: EntriesService,
    private readonly sleep: SleepService,
  ) {}

  async day(date: string): Promise<DiaryDayResponse> {
    return {
      date,
      entries: await this.entries.listDay(date),
      sleep: await this.sleep.listDay(date),
    };
  }
}

import { Injectable } from '@nestjs/common';
import type { DiaryDayResponse } from '@repo/contracts';
import { EntriesService } from '../entries/entries.service';

@Injectable()
export class DiaryService {
  constructor(private readonly entries: EntriesService) {}

  async day(date: string): Promise<DiaryDayResponse> {
    return { date, entries: await this.entries.listDay(date) };
  }
}

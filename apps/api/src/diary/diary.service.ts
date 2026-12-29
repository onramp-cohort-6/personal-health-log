import { Inject, Injectable } from '@nestjs/common';
import type { DiaryCalendarResponse, DiaryDayResponse } from '@repo/contracts';
import { dateFromDay, dayFromDate } from '../common';
import { SCOPED_DB, type ScopedClient } from '../database/scoped-db';
import { DosesService } from '../doses/doses.service';
import { EntriesService } from '../entries/entries.service';
import { SleepService } from '../sleep/sleep.service';

/** First and last diary day of a `YYYY-MM` month. */
function monthBounds(month: string): { first: string; last: string } {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    first: `${month}-01`,
    last: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

@Injectable()
export class DiaryService {
  constructor(
    @Inject(SCOPED_DB) private readonly db: ScopedClient,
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

  /** How many entries fall on each day of the month. Sleep and doses are not counted. */
  async calendar(month: string): Promise<DiaryCalendarResponse> {
    const { first, last } = monthBounds(month);
    const entries = await this.db.entry.findMany({
      where: {
        localDate: { gte: dateFromDay(first), lte: dateFromDay(last) },
      },
      select: { localDate: true },
    });
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const date = dayFromDate(entry.localDate);
      counts.set(date, (counts.get(date) ?? 0) + 1);
    }
    return {
      month,
      days: [...counts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
    };
  }
}

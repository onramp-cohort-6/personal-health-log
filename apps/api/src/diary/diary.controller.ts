import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  diaryCalendarRequestSchema,
  diaryDayRequestSchema,
  localDateSchema,
  type DiaryCalendarRequest,
  type DiaryCalendarResponse,
  type DiaryDayRequest,
  type DiaryDayResponse,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { DiaryService } from './diary.service';

@Controller('diary')
@ClinicScoped('PATIENT')
export class DiaryController {
  constructor(private readonly diaryService: DiaryService) {}

  @Get('days/:date')
  day(
    @Param('date', new ZodValidationPipe(localDateSchema)) date: string,
    @Query(new ZodValidationPipe(diaryDayRequestSchema))
    query: DiaryDayRequest,
  ): Promise<DiaryDayResponse> {
    return this.diaryService.day(date, query.timeZone);
  }

  @Get('calendar')
  calendar(
    @Query(new ZodValidationPipe(diaryCalendarRequestSchema))
    query: DiaryCalendarRequest,
  ): Promise<DiaryCalendarResponse> {
    return this.diaryService.calendar(query.month);
  }
}

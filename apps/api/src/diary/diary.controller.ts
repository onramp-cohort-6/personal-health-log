import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  diaryCalendarRequestSchema,
  diaryDayRequestSchema,
  diarySearchRequestSchema,
  localDateSchema,
  type DiaryCalendarRequest,
  type DiaryCalendarResponse,
  type DiaryDayRequest,
  type DiaryDayResponse,
  type DiarySearchRequest,
  type DiarySearchResponse,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { DiarySearchService } from './diary-search.service';
import { DiaryService } from './diary.service';

@Controller('diary')
@ClinicScoped('PATIENT')
export class DiaryController {
  constructor(
    private readonly diaryService: DiaryService,
    private readonly diarySearch: DiarySearchService,
  ) {}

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

  @Post('search')
  @HttpCode(200)
  search(
    @Body(new ZodValidationPipe(diarySearchRequestSchema))
    body: DiarySearchRequest,
  ): Promise<DiarySearchResponse> {
    return this.diarySearch.search(body);
  }
}

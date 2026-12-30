import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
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
import { ThrottlePerUser } from '../common/throttle-per-user.decorator';
import { DiarySearchService } from './diary-search.service';
import { DiaryService } from './diary.service';

/** For each patient. The page searches at every pause in typing. */
const SEARCHES_PER_HOUR = 1000;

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
  @UseGuards(ThrottlerGuard)
  @ThrottlePerUser(SEARCHES_PER_HOUR)
  search(
    @Body(new ZodValidationPipe(diarySearchRequestSchema))
    body: DiarySearchRequest,
  ): Promise<DiarySearchResponse> {
    return this.diarySearch.search(body);
  }
}

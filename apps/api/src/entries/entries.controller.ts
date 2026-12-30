import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  entryCreateRequestSchema,
  entryUpdateRequestSchema,
  type EntryCreateRequest,
  type EntryListResponse,
  type EntryResponse,
  type EntryUpdateRequest,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { ThrottlePerUser } from '../common/throttle-per-user.decorator';
import { EntriesService } from './entries.service';

/** For each patient and route: far more than anyone types in an hour. */
const WRITES_PER_HOUR = 300;

@Controller('entries')
@ClinicScoped('PATIENT')
@UseGuards(ThrottlerGuard)
@ThrottlePerUser(WRITES_PER_HOUR)
export class EntriesController {
  constructor(private readonly entriesService: EntriesService) {}

  @Get()
  list(): Promise<EntryListResponse> {
    return this.entriesService.list();
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(entryCreateRequestSchema))
    body: EntryCreateRequest,
  ): Promise<EntryResponse> {
    return this.entriesService.create(body);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(entryUpdateRequestSchema))
    body: EntryUpdateRequest,
  ): Promise<EntryResponse> {
    return this.entriesService.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.entriesService.remove(id);
  }
}

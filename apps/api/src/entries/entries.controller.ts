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
} from '@nestjs/common';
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
import { EntriesService } from './entries.service';

@Controller('entries')
@ClinicScoped('PATIENT')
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

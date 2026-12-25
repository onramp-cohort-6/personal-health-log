import { Controller, Get } from '@nestjs/common';
import type { EntryListResponse } from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { EntriesService } from './entries.service';

@Controller('entries')
@ClinicScoped('PATIENT')
export class EntriesController {
  constructor(private readonly entriesService: EntriesService) {}

  @Get()
  list(): Promise<EntryListResponse> {
    return this.entriesService.list();
  }
}

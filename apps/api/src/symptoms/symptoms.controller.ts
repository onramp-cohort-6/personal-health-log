import { Controller, Get } from '@nestjs/common';
import type { SymptomListResponse } from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { SymptomsService } from './symptoms.service';

@Controller('symptoms')
@ClinicScoped('PATIENT')
export class SymptomsController {
  constructor(private readonly symptomsService: SymptomsService) {}

  @Get()
  list(): Promise<SymptomListResponse> {
    return this.symptomsService.list();
  }
}

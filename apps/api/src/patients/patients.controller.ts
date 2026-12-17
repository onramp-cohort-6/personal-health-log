import { Controller, Get } from '@nestjs/common';
import type { PatientListResponse } from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { PatientsService } from './patients.service';

@Controller('patients')
@ClinicScoped('DOCTOR')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  listMine(): Promise<PatientListResponse> {
    return this.patientsService.listMine();
  }
}

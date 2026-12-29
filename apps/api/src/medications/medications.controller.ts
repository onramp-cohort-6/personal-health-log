import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  medicationCreateRequestSchema,
  medicationStopRequestSchema,
  medicationUpdateRequestSchema,
  type MedicationCreateRequest,
  type MedicationResponse,
  type MedicationStopRequest,
  type MedicationUpdateRequest,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { MedicationsService } from './medications.service';

@Controller('medications')
@ClinicScoped('PATIENT')
export class MedicationsController {
  constructor(private readonly medicationsService: MedicationsService) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(medicationCreateRequestSchema))
    body: MedicationCreateRequest,
  ): Promise<MedicationResponse> {
    return this.medicationsService.create(body);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(medicationUpdateRequestSchema))
    body: MedicationUpdateRequest,
  ): Promise<MedicationResponse> {
    return this.medicationsService.update(id, body);
  }

  @Post(':id/stop')
  @HttpCode(HttpStatus.NO_CONTENT)
  stop(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(medicationStopRequestSchema))
    body: MedicationStopRequest,
  ): Promise<void> {
    return this.medicationsService.stop(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.medicationsService.remove(id);
  }
}

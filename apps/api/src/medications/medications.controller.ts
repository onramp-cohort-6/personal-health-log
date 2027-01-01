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
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import {
  medicationCreateRequestSchema,
  medicationStopRequestSchema,
  medicationUpdateRequestSchema,
  type MedicationCreateRequest,
  type MedicationListResponse,
  type MedicationResponse,
  type MedicationStopRequest,
  type MedicationUpdateRequest,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { ThrottlePerUser } from '../common/throttle-per-user.decorator';
import { MedicationsService } from './medications.service';

/** For each patient and route: far more than anyone types in an hour. */
const WRITES_PER_HOUR = 300;

@Controller('medications')
@ClinicScoped('PATIENT')
@UseGuards(ThrottlerGuard)
@ThrottlePerUser(WRITES_PER_HOUR)
export class MedicationsController {
  constructor(private readonly medicationsService: MedicationsService) {}

  @Get()
  @SkipThrottle()
  list(): Promise<MedicationListResponse> {
    return this.medicationsService.list();
  }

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

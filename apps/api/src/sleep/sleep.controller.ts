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
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  sleepCreateRequestSchema,
  sleepUpdateRequestSchema,
  type SleepCreateRequest,
  type SleepResponse,
  type SleepUpdateRequest,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { ThrottlePerUser } from '../common/throttle-per-user.decorator';
import { SleepService } from './sleep.service';

/** For each patient and route: far more than anyone types in an hour. */
const WRITES_PER_HOUR = 300;

@Controller('sleep')
@ClinicScoped('PATIENT')
@UseGuards(ThrottlerGuard)
@ThrottlePerUser(WRITES_PER_HOUR)
export class SleepController {
  constructor(private readonly sleepService: SleepService) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(sleepCreateRequestSchema))
    body: SleepCreateRequest,
  ): Promise<SleepResponse> {
    return this.sleepService.create(body);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(sleepUpdateRequestSchema))
    body: SleepUpdateRequest,
  ): Promise<SleepResponse> {
    return this.sleepService.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.sleepService.remove(id);
  }
}

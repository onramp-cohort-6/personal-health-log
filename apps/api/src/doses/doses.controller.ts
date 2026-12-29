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
  doseDueRequestSchema,
  doseUpdateRequestSchema,
  doseWhenNeededRequestSchema,
  type DoseDueRequest,
  type DoseResponse,
  type DoseUpdateRequest,
  type DoseWhenNeededRequest,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { DosesService } from './doses.service';

@Controller()
@ClinicScoped('PATIENT')
export class DosesController {
  constructor(private readonly dosesService: DosesService) {}

  @Put('medications/:id/doses/due')
  recordDue(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(doseDueRequestSchema)) body: DoseDueRequest,
  ): Promise<DoseResponse> {
    return this.dosesService.recordDue(id, body);
  }

  @Post('medications/:id/doses')
  recordWhenNeeded(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(doseWhenNeededRequestSchema))
    body: DoseWhenNeededRequest,
  ): Promise<DoseResponse> {
    return this.dosesService.recordWhenNeeded(id, body);
  }

  @Put('doses/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(doseUpdateRequestSchema))
    body: DoseUpdateRequest,
  ): Promise<DoseResponse> {
    return this.dosesService.update(id, body);
  }

  @Delete('doses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.dosesService.remove(id);
  }
}

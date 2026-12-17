import { Controller, Get } from '@nestjs/common';
import type { MembershipListResponse } from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ClinicsService } from './clinics.service';

@Controller('clinics')
export class ClinicsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  @Get()
  listMine(@CurrentUser('id') userId: string): Promise<MembershipListResponse> {
    return this.clinicsService.listMine(userId);
  }
}

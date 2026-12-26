import { Controller, Get, Query } from '@nestjs/common';
import {
  memberListQuerySchema,
  type MemberListQuery,
  type MemberListResponse,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { MembersService } from './members.service';

@Controller('members')
@ClinicScoped('ADMIN')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(memberListQuerySchema)) query: MemberListQuery,
  ): Promise<MemberListResponse> {
    return this.membersService.list(query);
  }
}

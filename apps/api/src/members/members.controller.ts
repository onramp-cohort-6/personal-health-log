import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  assignmentUpdateRequestSchema,
  memberListQuerySchema,
  type AssignmentListResponse,
  type AssignmentUpdateRequest,
  type MemberListQuery,
  type MemberListResponse,
} from '@repo/contracts';
import { ClinicScoped } from '../clinics';
import { ZodValidationPipe } from '../common/pipes';
import { AssignmentsService } from './assignments.service';
import { MembersService } from './members.service';

@Controller('members')
@ClinicScoped('ADMIN')
export class MembersController {
  constructor(
    private readonly membersService: MembersService,
    private readonly assignmentsService: AssignmentsService,
  ) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(memberListQuerySchema)) query: MemberListQuery,
  ): Promise<MemberListResponse> {
    return this.membersService.list(query);
  }

  @Get(':id/assignments')
  listAssignments(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AssignmentListResponse> {
    return this.assignmentsService.list(id);
  }

  @Patch(':id/assignments')
  updateAssignments(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(assignmentUpdateRequestSchema))
    body: AssignmentUpdateRequest,
  ): Promise<AssignmentListResponse> {
    return this.assignmentsService.update(id, body);
  }
}

import { Module } from '@nestjs/common';
import { AssignmentsService } from './assignments.service';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

@Module({
  providers: [MembersService, AssignmentsService],
  controllers: [MembersController],
})
export class MembersModule {}

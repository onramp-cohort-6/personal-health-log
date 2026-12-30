import { Module } from '@nestjs/common';
import { SymptomsController } from './symptoms.controller';
import { SymptomsService } from './symptoms.service';

@Module({
  providers: [SymptomsService],
  controllers: [SymptomsController],
  exports: [SymptomsService],
})
export class SymptomsModule {}

import { Module } from '@nestjs/common';
import { SleepController } from './sleep.controller';
import { SleepService } from './sleep.service';

@Module({
  providers: [SleepService],
  controllers: [SleepController],
  exports: [SleepService],
})
export class SleepModule {}

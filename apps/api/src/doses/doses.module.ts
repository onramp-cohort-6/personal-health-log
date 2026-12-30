import { Module } from '@nestjs/common';
import { DosesController } from './doses.controller';
import { DosesService } from './doses.service';

@Module({
  providers: [DosesService],
  controllers: [DosesController],
  exports: [DosesService],
})
export class DosesModule {}

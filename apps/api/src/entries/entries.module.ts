import { Module } from '@nestjs/common';
import { SymptomsModule } from '../symptoms/symptoms.module';
import { EntriesController } from './entries.controller';
import { EntriesService } from './entries.service';

@Module({
  imports: [SymptomsModule],
  providers: [EntriesService],
  controllers: [EntriesController],
  exports: [EntriesService],
})
export class EntriesModule {}

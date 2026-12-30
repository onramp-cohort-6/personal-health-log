import { Module } from '@nestjs/common';
import { EntriesModule } from '../entries/entries.module';
import { SleepModule } from '../sleep/sleep.module';
import { DiaryController } from './diary.controller';
import { DiaryService } from './diary.service';

@Module({
  imports: [EntriesModule, SleepModule],
  providers: [DiaryService],
  controllers: [DiaryController],
})
export class DiaryModule {}

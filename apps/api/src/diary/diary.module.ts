import { Module } from '@nestjs/common';
import { EntriesModule } from '../entries/entries.module';
import { DiaryController } from './diary.controller';
import { DiaryService } from './diary.service';

@Module({
  imports: [EntriesModule],
  providers: [DiaryService],
  controllers: [DiaryController],
})
export class DiaryModule {}

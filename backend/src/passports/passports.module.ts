import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { PassportReaderService } from './passport-reader.service.js';
import { PassportsController } from './passports.controller.js';

@Module({
  imports: [FilesModule],
  controllers: [PassportsController],
  providers: [PassportReaderService],
})
export class PassportsModule {}

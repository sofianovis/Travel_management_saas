import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { SettingsService } from './settings.service.js';
import { SettingsController } from './settings.controller.js';

@Module({
  imports: [FilesModule],
  controllers: [SettingsController],
  providers: [SettingsService],
})
export class SettingsModule {}

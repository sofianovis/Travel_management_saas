import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { env } from '../config/env.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { FileStorage, LocalDiskStorage } from './storage/file-storage.js';

@Module({
  imports: [PrismaModule],
  controllers: [FilesController],
  providers: [
    FilesService,
    // Swap for an S3-compatible implementation here (roadmap step 16).
    { provide: FileStorage, useFactory: () => new LocalDiskStorage(env().FILES_DIR) },
  ],
  exports: [FilesService],
})
export class FilesModule {}

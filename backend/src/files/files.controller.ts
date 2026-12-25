import { BadRequestException, Body, Controller, Get, Param, Post, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { IsIn } from 'class-validator';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { FILE_MESSAGES, FILE_PURPOSES, type FilePurpose } from './file-types.js';
import { FilesService } from './files.service.js';
import { SingleFileUploadInterceptor } from './upload.interceptor.js';
import { later } from '../common/i18n/language.js';

export class UploadFileDto {
  @IsIn(FILE_PURPOSES, { message: later('نوع المرفق غير معروف', 'Type de pièce jointe inconnu') })
  purpose: FilePurpose;
}

/**
 * Upload and download of private files. Replaces the public /uploads static
 * folder (audit S4) and the missing /bookings/upload endpoint (audit B1).
 * Signed-in users only (global guard); access rules are in FilesService.
 */
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  /** multipart/form-data: `file` (≤ 5 MB) and `purpose`. Returns the file summary; send its id with the record. */
  @Post()
  @UseInterceptors(SingleFileUploadInterceptor)
  upload(@CurrentUser() user: AuthUser, @Body() body: UploadFileDto, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException(FILE_MESSAGES.missing());
    return this.filesService.upload(user, body.purpose, file);
  }

  @Get(':id')
  async download(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const { file, stream } = await this.filesService.open(user, id);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.size),
      'Content-Disposition': contentDisposition(file.originalName),
      // Personal documents: never kept by shared caches or on disk by the browser.
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(stream);
  }
}

/** `inline` with an ASCII fallback name plus the UTF-8 name (RFC 6266 / 5987). */
function contentDisposition(name: string) {
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

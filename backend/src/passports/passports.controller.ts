import { BadRequestException, Body, Controller, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { buffer } from 'node:stream/consumers';
import { IsUUID } from 'class-validator';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { later, say } from '../common/i18n/language.js';
import { FILE_MESSAGES } from '../files/file-types.js';
import { FilesService } from '../files/files.service.js';
import type { PhotoReading } from './mrz.js';
import { PassportReaderService } from './passport-reader.service.js';

export class ReadPassportDto {
  @IsUUID('all', { message: later('الملف غير موجود', 'Fichier introuvable') })
  fileId: string;
}

@Controller('passports')
export class PassportsController {
  constructor(
    private readonly files: FilesService,
    private readonly reader: PassportReaderService,
  ) {}

  /**
   * Reads a passport scan already uploaded (POST /files, or attached to a
   * customer) and returns its data for the form. Nothing is saved: staff
   * check the values, then save the customer as usual. `reading` is null when
   * the photo shows no readable passport; `turn`: how to turn the photo for a
   * person to read it. Open to whoever may open the file.
   */
  @Post('read')
  @HttpCode(200)
  async read(@CurrentUser() user: AuthUser, @Body() { fileId }: ReadPassportDto): Promise<PhotoReading | { reading: null; turn: 0 }> {
    const { file, stream } = await this.files.open(user, fileId);
    if (file.purpose !== 'customer_passport' || file.mimeType === 'application/pdf') {
      stream.destroy();
      if (file.purpose !== 'customer_passport') throw new NotFoundException(FILE_MESSAGES.notFound());
      throw new BadRequestException(say(
        'لا يمكن قراءة جواز بصيغة PDF. أرفق صورة للجواز',
        'Un passeport en PDF ne peut pas être lu. Joignez une photo du passeport',
      ));
    }
    return (await this.reader.read(await buffer(stream))) ?? { reading: null, turn: 0 };
  }
}

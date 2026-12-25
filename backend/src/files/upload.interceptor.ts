import { BadRequestException, CallHandler, ExecutionContext, Injectable, NestInterceptor, PayloadTooLargeException } from '@nestjs/common';
import multer from 'multer';
import { FILE_MESSAGES, MAX_FILE_BYTES } from './file-types.js';
import { say } from '../common/i18n/language.js';

/**
 * Reads one multipart file from the field `file` into memory (at most 5 MB).
 *
 * Multer is called directly instead of through Nest's FileInterceptor so its
 * errors come back in the caller's language and the API's usual error shape, and so file
 * names are decoded as UTF-8 (Arabic names otherwise arrive garbled).
 */
@Injectable()
export class SingleFileUploadInterceptor implements NestInterceptor {
  private readonly handle = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5, fieldSize: 1024 },
    defParamCharset: 'utf8',
  }).single('file');

  async intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    // The answer is written here, not in Multer's callback, which runs outside the request's language (common/i18n/language.ts).
    const error = await new Promise<unknown>((resolve) => this.handle(http.getRequest(), http.getResponse(), resolve));
    if (error) throw toHttpError(error);
    return next.handle();
  }
}

function toHttpError(error: unknown) {
  const code = error instanceof multer.MulterError ? error.code : undefined;
  if (code === 'LIMIT_FILE_SIZE') return new PayloadTooLargeException(FILE_MESSAGES.tooLarge());
  if (code === 'LIMIT_FILE_COUNT' || code === 'LIMIT_UNEXPECTED_FILE') {
    return new BadRequestException(say('يرجى إرسال ملف واحد فقط', 'Envoyez un seul fichier'));
  }
  return new BadRequestException(say('تعذرت قراءة الملف المرسل', 'Le fichier envoyé est illisible'));
}

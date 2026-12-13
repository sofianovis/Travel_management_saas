import { BadRequestException, CallHandler, ExecutionContext, Injectable, NestInterceptor, PayloadTooLargeException } from '@nestjs/common';
import multer from 'multer';
import { FILE_MESSAGES, MAX_FILE_BYTES } from './file-types.js';

/**
 * Reads one multipart file from the field `file` into memory (at most 5 MB).
 *
 * Multer is called directly instead of through Nest's FileInterceptor so its
 * errors come back in Arabic in the API's usual error shape, and so file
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
    await new Promise<void>((resolve, reject) =>
      this.handle(http.getRequest(), http.getResponse(), (error: unknown) => (error ? reject(toHttpError(error)) : resolve())),
    );
    return next.handle();
  }
}

function toHttpError(error: unknown) {
  const code = error instanceof multer.MulterError ? error.code : undefined;
  if (code === 'LIMIT_FILE_SIZE') return new PayloadTooLargeException(FILE_MESSAGES.tooLarge);
  if (code === 'LIMIT_FILE_COUNT' || code === 'LIMIT_UNEXPECTED_FILE') {
    return new BadRequestException('يرجى إرسال ملف واحد فقط');
  }
  return new BadRequestException('تعذرت قراءة الملف المرسل');
}

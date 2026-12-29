import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { say } from '../i18n/language.js';

/**
 * One run of a save that must be recorded once (docs/SAVING.md). Carried by
 * the request's context; PrismaService.$transaction calls `seal` before each
 * commit, so "recorded" is written with the work itself, or not at all.
 */
export class SaveRun {
  /** Its work is in the database for certain. */
  recorded = false;

  constructor(
    readonly userId: string,
    readonly key: string,
    readonly attempt: string,
  ) {}

  /** This run's own line, as long as nobody took it over. */
  get own() {
    const { userId, key, attempt } = this;
    return { userId, key, attempt };
  }

  async seal(tx: Pick<Prisma.TransactionClient, 'savedRequest'>): Promise<void> {
    if (this.recorded) return;
    const { count } = await tx.savedRequest.updateMany({ where: { ...this.own, savedAt: null }, data: { savedAt: new Date() } });
    // Replaced by a later run while this one was slow: that one records it, so this one must not.
    if (count === 0) throw stillSaving();
  }
}

/** 409: the same save is running; its end is not known yet. */
export const stillSaving = () =>
  new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: 'still_saving',
    message: say('الحفظ ما زال جارياً. انتظر لحظة ثم اضغط مرة أخرى', 'L’enregistrement est encore en cours. Attendez un instant, puis appuyez de nouveau'),
  });

/** 409: it is recorded, but the first answer cannot be given again for what is asked now. */
export const alreadySaved = () =>
  new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: 'already_saved',
    message: say(
      'سُجّلت هذه العملية من قبل. أغلق النافذة وتحقق من القائمة قبل تسجيل غيرها',
      'Cette opération est déjà enregistrée. Fermez la fenêtre et vérifiez la liste avant d’en enregistrer une autre',
    ),
  });

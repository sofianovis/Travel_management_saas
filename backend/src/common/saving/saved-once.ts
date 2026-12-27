import { createHmac, randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { BadRequestException, CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type SavedRequest } from '@prisma/client';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth-user.js';
import { env } from '../../config/env.js';
import { say } from '../i18n/language.js';
import { requestContext } from '../logging/request-context.js';
import { hiddenFieldsFor, serializeForResponse } from '../serialization/response-serializer.js';
import { alreadySaved, SaveRun, stillSaving } from './save-run.js';

/** The key of a save, made by the page (frontend/src/lib/api/once.ts). */
export const SAVE_KEY_HEADER = 'Idempotency-Key';

const SAVED_ONCE = 'savedOnce';

/**
 * A route whose save is recorded once, however many times it arrives with the
 * same key (docs/SAVING.md). Its work goes in one interactive transaction, or
 * is refused the second time by the state it leaves. Never on a route whose
 * answer holds a secret (sign-in, support): answers are kept for a day.
 */
export const SavedOnce = () => SetMetadata(SAVED_ONCE, true);
/** For the test that looks at every route. */
export const isSavedOnce = (handler: object) => Reflect.getMetadata(SAVED_ONCE, handler) === true;

const SECOND = 1000;
/** How long the same save waits for the run before it. */
const WAIT = 10 * SECOND;
const POLL = 200;
/** A run that has recorded nothing after this long belongs to a server that stopped. */
const ABANDONED = 30 * SECOND;
const KEPT = 24 * 3600 * SECOND;
const SWEEP_EVERY = 3600 * SECOND;

type Claim = { run: SaveRun } | { answer: unknown };

/** Global interceptor for the routes marked `@SavedOnce()`. Outside the serializer: it keeps what the page received. */
@Injectable()
export class SavedOnceInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SavedOnceInterceptor.name);
  private nextSweep = 0;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const key = request.get(SAVE_KEY_HEADER);
    if (key === undefined || !request.user || !this.reflector.get<boolean>(SAVED_ONCE, context.getHandler())) return next.handle();
    if (!isUUID(key)) throw new BadRequestException(say('مفتاح الحفظ غير صالح', 'Clé d’enregistrement non valide'));
    return from(this.once(request, request.user, key, next));
  }

  private async once(request: Request, user: AuthUser, key: string, next: CallHandler): Promise<unknown> {
    this.sweep();
    const claim = await this.claim(user.userId, key, fingerprint(request, user));
    // Costs are hidden again: this person's rights may have changed since.
    if ('answer' in claim) return serializeForResponse(claim.answer, undefined, hiddenFieldsFor(user));

    const { run } = claim;
    const store = requestContext.getStore();
    if (store) store.save = run;
    let answer: unknown;
    try {
      answer = await lastValueFrom(next.handle(), { defaultValue: undefined });
    } catch (error) {
      await this.release(run);
      throw error;
    }
    await this.keep(run, answer);
    return answer;
  }

  /** The right to run this save, or the answer the first run gave. */
  private async claim(userId: string, key: string, request: string): Promise<Claim> {
    const deadline = Date.now() + WAIT;
    for (;;) {
      const run = new SaveRun(userId, key, randomUUID());
      const { count } = await this.prisma.savedRequest.createMany({ data: [{ ...run.own, request, startedAt: new Date() }], skipDuplicates: true });
      if (count === 1) return { run };

      const known = await this.prisma.savedRequest.findUnique({ where: { userId_key: { userId, key } } });
      if (known?.answeredAt) {
        if (known.request !== request) throw alreadySaved();
        return { answer: known.answer ?? undefined };
      }
      if (known && isAbandoned(known) && (await this.takeOver(known, run, request))) return { run };
      // `known` is null when the first run was refused in between: the key is free again.
      // Recorded a while ago and never answered: its answer is lost.
      if (known?.savedAt && Date.now() - known.savedAt.getTime() > WAIT) throw alreadySaved();
      if (known && Date.now() >= deadline) throw known.savedAt ? alreadySaved() : stillSaving();
      if (known) await pause(POLL);
    }
  }

  /** Waits for a first run about to commit, and then takes nothing: its line has a `savedAt`. */
  private async takeOver(known: SavedRequest, run: SaveRun, request: string): Promise<boolean> {
    const { count } = await this.prisma.savedRequest.updateMany({
      where: { userId: known.userId, key: known.key, attempt: known.attempt, savedAt: null },
      data: { attempt: run.attempt, request, startedAt: new Date() },
    });
    return count === 1;
  }

  /** After a refusal or a failure the key is free again, unless the work was recorded before it. */
  private async release(run: SaveRun) {
    await this.prisma.savedRequest.deleteMany({ where: { ...run.own, savedAt: null } })
      // Left behind, it is taken over by the next run (ABANDONED).
      .catch((error: unknown) => this.logger.warn(`Could not release a save: ${String(error)}`));
  }

  /** Never throws: the work is recorded, the page must hear so. */
  private async keep(run: SaveRun, answer: unknown) {
    const now = new Date();
    try {
      await this.prisma.savedRequest.updateMany({
        where: run.own,
        data: { answeredAt: now, answer: asJson(answer), ...(run.recorded ? {} : { savedAt: now }) },
      });
    } catch (error) {
      this.logger.warn(`Could not keep the answer of a save: ${String(error)}`);
    }
  }

  /** Once an hour, in the background: answers older than a day, and old lines of RecordEdit. */
  private sweep() {
    const now = Date.now();
    if (now < this.nextSweep) return;
    this.nextSweep = now + SWEEP_EVERY;
    Promise.all([
      this.prisma.savedRequest.deleteMany({ where: { startedAt: { lt: new Date(now - KEPT) } } }),
      this.prisma.recordEdit.deleteMany({ where: { changedAt: { lt: new Date(now - 30 * KEPT) } } }),
    ]).catch((error: unknown) => this.logger.warn(`Clean-up of saves failed: ${String(error)}`));
  }
}

const isAbandoned = ({ savedAt, startedAt }: SavedRequest) => savedAt === null && Date.now() - startedAt.getTime() > ABANDONED;

/** Says whether two requests ask for the same thing. With the server's secret: a new account's password is in one of them. */
const fingerprint = ({ method, originalUrl, body }: Request, { agencyId }: AuthUser) =>
  createHmac('sha256', env().JWT_SECRET).update(JSON.stringify([agencyId, method, originalUrl, body ?? null])).digest('hex');

/** As it goes to the page: dates as text. */
const asJson = (answer: unknown) => (answer == null ? Prisma.DbNull : (JSON.parse(JSON.stringify(answer)) as Prisma.InputJsonValue));

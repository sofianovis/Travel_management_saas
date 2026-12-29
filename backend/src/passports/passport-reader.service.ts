import { Injectable, InternalServerErrorException, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { Worker } from 'node:worker_threads';
import { say } from '../common/i18n/language.js';
import type { PhotoReading } from './mrz.js';
import type { WorkerAnswer } from './reader.worker.js';

/** Beyond this many photos waiting, callers are asked to try again: about 20 seconds of reading. */
const MAX_WAITING = 10;
/** A photo takes one to three seconds; past this, the thread is stuck. */
const TIMEOUT_MS = 30_000;
/** The thread holds about 150 MB: it is stopped when nobody has read a passport for this long. */
const IDLE_MS = 5 * 60_000;

interface Job {
  photo: Uint8Array;
  resolve: (result: PhotoReading | null) => void;
  reject: (error: Error) => void;
}

/** The part of a worker thread used here, so tests can stand in for it. */
export type ReaderThread = Pick<Worker, 'on' | 'postMessage' | 'terminate' | 'unref'>;

/**
 * Reads passports one after another in a separate thread, started with the
 * first photo. A crash or a stuck photo fails that photo only: the next one
 * gets a new thread. Nothing read is stored or logged.
 */
@Injectable()
export class PassportReaderService implements OnModuleDestroy {
  private readonly logger = new Logger(PassportReaderService.name);
  private readonly waiting: Job[] = [];
  private current: Job | null = null;
  private thread: ReaderThread | null = null;
  private timer: NodeJS.Timeout | undefined;

  /** The passport's data, or null when the photo shows none that can be read. */
  read(photo: Uint8Array): Promise<PhotoReading | null> {
    if (this.waiting.length >= MAX_WAITING) {
      throw new ServiceUnavailableException(say(
        'قراءة الجوازات مشغولة حالياً. أعد المحاولة بعد لحظات',
        'La lecture des passeports est très demandée. Réessayez dans un instant',
      ));
    }
    // Written here, in the language of the request: the answer comes from another thread.
    const failure = say('تعذرت قراءة الجواز. أعد المحاولة أو أدخل البيانات يدوياً', 'La lecture du passeport a échoué. Réessayez ou saisissez les données');
    return new Promise<PhotoReading | null>((resolve, reject) => {
      this.waiting.push({ photo, resolve, reject: () => reject(new InternalServerErrorException(failure)) });
      this.next();
    });
  }

  onModuleDestroy() {
    this.stopThread();
  }

  private next() {
    if (this.current) return;
    clearTimeout(this.timer);
    this.current = this.waiting.shift() ?? null;
    if (!this.current) {
      if (this.thread) this.timer = setTimeout(() => this.stopThread(), IDLE_MS).unref();
      return;
    }
    this.thread ??= this.openThread();
    this.timer = setTimeout(() => this.fail('no answer in time'), TIMEOUT_MS);
    this.thread.postMessage(this.current.photo);
  }

  private openThread(): ReaderThread {
    const thread = this.startThread();
    // Never keeps the API running by itself.
    thread.unref();
    // A thread already replaced has nothing more to say.
    const ifCurrent = (run: () => void) => () => { if (this.thread === thread) run(); };
    thread.on('message', (answer: WorkerAnswer) => ifCurrent(() => this.done(answer))());
    thread.on('error', (error: Error) => ifCurrent(() => this.fail(error.message))());
    thread.on('exit', ifCurrent(() => this.fail('the thread stopped')));
    return thread;
  }

  /** Replaced in unit tests. */
  protected startThread(): ReaderThread {
    return new Worker(new URL('./reader.worker.js', import.meta.url));
  }

  private done({ result, problem }: WorkerAnswer) {
    if (problem) this.logger.warn(`A passport photo could not be opened: ${problem}`);
    const job = this.current;
    this.current = null;
    job?.resolve(result);
    this.next();
  }

  private fail(reason: string) {
    this.logger.error(`Passport reading failed: ${reason}`);
    this.stopThread();
    const job = this.current;
    this.current = null;
    job?.reject(new Error(reason));
    this.next();
  }

  private stopThread() {
    clearTimeout(this.timer);
    const thread = this.thread;
    this.thread = null;
    void thread?.terminate();
  }
}

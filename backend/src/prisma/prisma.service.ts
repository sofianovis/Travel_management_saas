import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { requestContext } from '../common/logging/request-context.js';
import { env } from '../config/env.js';

const { Pool } = pg;

type TransactionOptions = { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel };
/** What a list of queries resolves to, one result each. */
type Results<P extends Prisma.PrismaPromise<any>[]> = { [K in keyof P]: Awaited<P[K]> };

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // Idle connections do not keep a finished program open: the commands of
    // src/cli stayed 10 seconds after their work, the time the pool keeps such a
    // connection. The API does not depend on it: its HTTP server keeps it running.
    const pool = new Pool({ connectionString: env().DATABASE_URL, allowExitOnIdle: true });
    const adapter = new PrismaPg(pool);
    super({ adapter });
  }

  /**
   * On a route marked `@SavedOnce()`, the first interactive transaction also
   * writes "recorded" for the save under way (docs/SAVING.md), last thing before
   * its commit. Elsewhere, and for lists of queries, Prisma's own method.
   */
  override $transaction<P extends Prisma.PrismaPromise<any>[]>(queries: [...P], options?: TransactionOptions): Promise<Results<P>>;
  override $transaction<R>(work: (tx: Prisma.TransactionClient) => Promise<R>, options?: TransactionOptions): Promise<R>;
  override async $transaction(work: any, options?: TransactionOptions): Promise<unknown> {
    const save = requestContext.getStore()?.save;
    if (typeof work !== 'function' || !save) return super.$transaction(work, options);
    const result = await super.$transaction(async (tx) => {
      const done: unknown = await work(tx);
      await save.seal(tx);
      return done;
    }, options);
    save.recorded = true;
    return result;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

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

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

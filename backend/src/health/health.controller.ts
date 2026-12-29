import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { access, constants, mkdir } from 'node:fs/promises';
import { Public } from '../common/auth/access.decorators.js';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A check that takes longer than this counts as failed. */
const CHECK_TIMEOUT_MS = 3_000;

type Check = 'database' | 'files';

/**
 * For Docker, the reverse proxy and uptime monitors. Public, so it only says
 * which part is down; the reason goes to the logs.
 */
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The process answers. Does not look at the database, so a database outage never restarts the API. */
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /** The API can do its work: the database answers and the files folder is writable. */
  @Get('ready')
  async ready() {
    const checks = {
      database: await this.passes('database', () => this.prisma.$queryRaw`SELECT 1`),
      files: await this.passes('files', async () => {
        await mkdir(env().FILES_DIR, { recursive: true });
        await access(env().FILES_DIR, constants.W_OK);
      }),
    };
    if (!checks.database || !checks.files) throw new ServiceUnavailableException({ status: 'unavailable', checks });
    return { status: 'ok', checks };
  }

  private async passes(name: Check, check: () => Promise<unknown>): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${CHECK_TIMEOUT_MS} ms`)), CHECK_TIMEOUT_MS);
    });
    try {
      await Promise.race([check(), timeout]);
      return true;
    } catch (error) {
      this.logger.error(`Health check failed: ${name}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

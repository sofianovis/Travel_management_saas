import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

/**
 * Columns replaced in step 7 and dropped by a migration in step 8. Omitted
 * from every query result, so no endpoint returns base64 passport scans
 * again, and the compiler flags any code still reading them. A one-off
 * script can opt back in per query (`omit: { personalPhotoData: false }`).
 */
export const LEGACY_COLUMNS = {
  customer: { personalPhotoData: true, passportImageData: true, personalPhotoName: true, passportImageName: true },
  agencySettings: { logoUrl: true },
  generalBooking: { attachments: true },
} as const satisfies Prisma.GlobalOmitConfig;

type ClientOptions = Prisma.PrismaClientOptions & { omit: typeof LEGACY_COLUMNS };

/**
 * The service typed as a transaction client, for helpers that run both inside
 * `$transaction(async (tx) => …)` and outside it. The global omit only
 * narrows result types, which Prisma's TransactionClient type does not know
 * about; at runtime they are the same kind of client.
 *
 * A plain function on purpose: Prisma wraps the client in a proxy, and a
 * getter or method on this class sees the unwrapped object, which has no
 * model delegates (`this.tillShift` is undefined there).
 */
export function asTransactionClient(prisma: PrismaService): Prisma.TransactionClient {
  return prisma as unknown as Prisma.TransactionClient;
}

@Injectable()
export class PrismaService extends PrismaClient<ClientOptions> implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const pool = new Pool({ connectionString: env().DATABASE_URL });
    const adapter = new PrismaPg(pool);
    super({ adapter, omit: LEGACY_COLUMNS });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

import { Prisma } from '@prisma/client';
import { businessDate } from './dates.js';

/** Letter in front of a booking number: general bookings (B-…) or Umrah (U-…). */
export type ReferenceSeries = 'B' | 'U';

/** "B-2026-0001". Four digits at least; a busier year simply uses more. */
export const formatReference = (series: ReferenceSeries, year: number, number: number): string =>
  `${series}-${year}-${String(number).padStart(4, '0')}`;

/**
 * The agency's next booking number for the current year in Algiers. The
 * upsert locks the counter row until the transaction ends: a booking saved
 * at the same moment waits, then gets the following number, and a failed
 * save gives its number back.
 */
export async function nextReference(tx: Prisma.TransactionClient, series: ReferenceSeries, agencyId: string): Promise<string> {
  const year = Number(businessDate().slice(0, 4));
  const [row] = await tx.$queryRaw<Array<{ lastNumber: number }>>`
    INSERT INTO "BookingCounter" ("agencyId", "series", "year", "lastNumber") VALUES (${agencyId}, ${series}, ${year}, 1)
    ON CONFLICT ("agencyId", "series", "year") DO UPDATE SET "lastNumber" = "BookingCounter"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return formatReference(series, year, row.lastNumber);
}

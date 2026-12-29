import type { Prisma } from '@prisma/client';

/**
 * "The next departure first" (UI audit, piece 6, step D): the groups still to
 * leave, the soonest first; then those without a date yet; then those that
 * left, the latest first. A group leaving `today` is still to leave.
 *
 * No single sort says this, so the list is read as three lists put end to end.
 * The id breaks ties, so rows never move between pages.
 */
export const nextDepartureFirst = (today: Date): Array<{ where: Prisma.UmrahPackageWhereInput; orderBy: Prisma.UmrahPackageOrderByWithRelationInput[] }> => [
  { where: { departure: { gte: today } }, orderBy: [{ departure: 'asc' }, { id: 'asc' }] },
  { where: { departure: null }, orderBy: [{ name: 'asc' }, { id: 'asc' }] },
  { where: { departure: { lt: today } }, orderBy: [{ departure: 'desc' }, { id: 'asc' }] },
];

/** What to read of each list, put end to end, for one page. `counts`: the rows in each of them. */
export function partsOfPage(counts: readonly number[], { skip, take }: { skip: number; take: number }): Array<{ skip: number; take: number }> {
  let start = 0;
  return counts.map((count) => {
    const from = Math.min(Math.max(skip - start, 0), count);
    const to = Math.min(Math.max(skip + take - start, 0), count);
    start += count;
    return { skip: from, take: to - from };
  });
}

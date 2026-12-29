import { partsOfPage } from './umrah-package-order.js';

describe('partsOfPage', () => {
  const all = (counts: number[], take: number) => {
    const total = counts.reduce((sum, count) => sum + count, 0);
    const pages = Math.ceil(total / take) || 1;
    return Array.from({ length: pages }, (_, page) =>
      partsOfPage(counts, { skip: page * take, take }).flatMap((part, list) =>
        Array.from({ length: part.take }, (_, i) => `${list}:${part.skip + i}`)));
  };

  it('shows every row once and in order, whatever the size of the pages', () => {
    for (const counts of [[3, 1, 4], [0, 0, 5], [5, 0, 0], [2, 0, 2], [0, 0, 0]]) {
      const rows = counts.flatMap((count, list) => Array.from({ length: count }, (_, i) => `${list}:${i}`));
      for (const take of [1, 2, 3, 25]) {
        const pages = all(counts, take);
        expect(pages.flat()).toEqual(rows);
        for (const page of pages.slice(0, -1)) expect(page).toHaveLength(take);
      }
    }
  });

  it('reads nothing past the end', () => {
    expect(partsOfPage([2, 1, 1], { skip: 50, take: 25 }).map(({ take }) => take)).toEqual([0, 0, 0]);
  });
});

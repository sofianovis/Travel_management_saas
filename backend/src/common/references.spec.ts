import { formatReference } from './references.js';

describe('formatReference', () => {
  it('pads to four digits and keeps longer numbers whole', () => {
    expect(formatReference('B', 2026, 1)).toBe('B-2026-0001');
    expect(formatReference('U', 2026, 12345)).toBe('U-2026-12345');
  });
});

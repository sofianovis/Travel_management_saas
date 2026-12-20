import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('../config/env.js', () => ({ env: () => ({ JWT_SECRET: 'x'.repeat(32) }) }));

/** What the token says: an admin of branch b-old (possibly outdated). */
const token = { sub: 'u1', email: 'a@example.invalid', role: 'admin', isSystemAdmin: true, agencyId: 'ag1', branchId: 'b-old' };
const strategyWith = (row: object | null) =>
  new JwtStrategy({ user: { findUnique: vi.fn().mockResolvedValue(row) } } as unknown as PrismaService);
const dbUser = (over: object = {}) => ({
  id: 'u1', email: 'a@example.invalid', role: 'employee', isActive: true, agencyId: 'ag1', branchId: 'b-new',
  rights: [], customRights: false, refundLimit: null, agency: { isActive: true }, ...over,
});

describe('JwtStrategy.validate (checked against the database on every request)', () => {
  it('role, branch and platform-admin flag come from the database, not the token', async () => {
    const user = await strategyWith(dbUser()).validate(token);
    expect(user).toEqual({
      userId: 'u1', email: 'a@example.invalid', role: 'employee', isSystemAdmin: false,
      agencyId: 'ag1', branchId: 'b-new', impersonatedBy: undefined, rights: ['booking.cost'], refundLimit: null,
    });
  });

  it('rights and refund limit are read again on every request: a change applies without signing in again', async () => {
    const custom = await strategyWith(dbUser({ rights: ['money.refund', 'gone.right'], customRights: true, refundLimit: 5000 })).validate(token);
    expect(custom).toMatchObject({ rights: ['money.refund'], refundLimit: 5000 });
    // Admins have every right and no limit, whatever is stored.
    const admin = await strategyWith(dbUser({ role: 'admin', rights: [], customRights: true, refundLimit: 5000 })).validate(token);
    expect(admin.rights).toContain('record.delete');
    expect(admin.refundLimit).toBeNull();
  });

  it('deleted user, disabled user or suspended agency: the session ends at once', async () => {
    for (const row of [null, dbUser({ isActive: false }), dbUser({ agency: { isActive: false } })]) {
      await expect(strategyWith(row).validate(token)).rejects.toThrow(UnauthorizedException);
    }
  });

  it('keeps the impersonation marker', async () => {
    const user = await strategyWith(dbUser()).validate({ ...token, impersonatedBy: 'platform-admin' });
    expect(user.impersonatedBy).toBe('platform-admin');
  });
});

import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { RefreshTokensService } from './refresh-tokens.service.js';

// The real bcrypt, with compare observable (ESM namespaces cannot be spied on).
vi.mock('bcryptjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('bcryptjs')>();
  return { ...actual, compare: vi.fn(actual.compare) };
});

const PASSWORD = 'longenough';
const hash = bcrypt.hashSync(PASSWORD, 4);
const account = (over: object = {}) => ({
  id: 'u1', name: 'مدير', email: 'a@example.invalid', password: hash, role: 'admin', isActive: true,
  agencyId: 'ag1', branchId: 'b1', language: null, rights: [] as string[], customRights: false, refundLimit: null,
  agency: { isActive: true }, ...over,
});

async function serviceWith(user: ReturnType<typeof account> | null) {
  const prisma = { user: { findUnique: vi.fn().mockResolvedValue(user) } };
  const jwt = { sign: vi.fn((payload: object) => `signed:${JSON.stringify(payload)}`) };
  const refreshTokens = { issue: vi.fn().mockResolvedValue({ token: 'rt', expiresAt: new Date() }) };
  const service = new AuthService(
    jwt as unknown as JwtService,
    prisma as unknown as PrismaService,
    refreshTokens as unknown as RefreshTokensService,
    { record: vi.fn() } as unknown as ActivityService,
  );
  await service.onModuleInit();
  return { service, jwt };
}

describe('AuthService.login', () => {
  it('returns a session without the password hash, and a refresh token for the cookie', async () => {
    const { service } = await serviceWith(account());
    const { body: session, refresh } = await service.login('a@example.invalid', PASSWORD);
    expect(refresh?.token).toBe('rt');
    expect(session.access_token).toMatch(/^signed:/);
    expect(JSON.stringify(session)).not.toContain(hash);
    expect(session.user).toMatchObject({ id: 'u1', role: 'admin', isSystemAdmin: false });
  });

  it('same 401 for unknown email, wrong password and disabled account', async () => {
    for (const user of [null, account(), account({ isActive: false })]) {
      const { service } = await serviceWith(user);
      const password = user && user.isActive ? 'wrong-password' : PASSWORD;
      await expect(service.login('a@example.invalid', password)).rejects.toThrow(UnauthorizedException);
    }
  });

  it('an unknown email still costs a bcrypt comparison (no timing shortcut)', async () => {
    const { service } = await serviceWith(null);
    vi.mocked(bcrypt.compare).mockClear();
    await expect(service.login('nobody@example.invalid', PASSWORD)).rejects.toThrow(UnauthorizedException);
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
    // Against the dummy hash, at full cost (10 rounds), like a real account.
    expect(bcrypt.getRounds(vi.mocked(bcrypt.compare).mock.calls[0][1] as string)).toBe(10);
  });

  it('suspended agency: refused with its own message once the password is right', async () => {
    const { service } = await serviceWith(account({ agency: { isActive: false } }));
    await expect(service.login('a@example.invalid', PASSWORD)).rejects.toThrow(ForbiddenException);
  });
});

describe('AuthService.issueSession', () => {
  it('impersonation tokens carry who is acting and expire in one hour', async () => {
    const { service, jwt } = await serviceWith(null);
    service.issueSession(account(), { impersonatedBy: 'platform-admin', expiresIn: '1h' });
    const [payload, options] = jwt.sign.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
    expect(payload).toMatchObject({ sub: 'u1', impersonatedBy: 'platform-admin' });
    expect(options).toEqual({ expiresIn: '1h' });
  });
});

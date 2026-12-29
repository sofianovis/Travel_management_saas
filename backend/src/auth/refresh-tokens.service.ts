import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { later } from '../common/i18n/language.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Same message for every refusal: the client only needs to sign in again. */
export const SESSION_ENDED = later('انتهت الجلسة. يرجى تسجيل الدخول من جديد.', 'La session a expiré. Reconnectez-vous.');

/** A new refresh token for the browser cookie. */
export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
}

/** Result of presenting a refresh token. */
export interface Rotation {
  userId: string;
  familyId: string;
  /** The replacement token; absent when a just-replaced token is replayed within the grace period. */
  next?: IssuedRefreshToken;
}

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/** Revokes every sign-in of a user (password change, deactivation). */
export async function revokeUserSessions(prisma: Pick<PrismaService, 'refreshToken'>, userId: string) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/**
 * Refresh tokens with rotation and reuse detection.
 *
 * - The secret is 256 random bits, sent only in an httpOnly cookie; the
 *   database keeps its SHA-256.
 * - Every use replaces it with a new token of the same "family" (one
 *   sign-in). Presenting a replaced token again means a copy was taken:
 *   the whole family is revoked and both holders must sign in again.
 *   Exception: within a few seconds of the replacement (two tabs that
 *   refreshed at the same moment), the old token still gets an access
 *   token, but no new refresh token.
 * - Idle timeout (REFRESH_TOKEN_DAYS) and absolute timeout
 *   (SESSION_MAX_DAYS) both apply.
 */
@Injectable()
export class RefreshTokensService {
  private readonly logger = new Logger(RefreshTokensService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Starts a new sign-in (family) for the user. */
  async issue(userId: string): Promise<IssuedRefreshToken> {
    const now = Date.now();
    const familyExpiresAt = new Date(now + env().SESSION_MAX_DAYS * DAY_MS);
    // Housekeeping: drop this user's sign-ins that can no longer be used.
    await this.prisma.refreshToken.deleteMany({ where: { userId, familyExpiresAt: { lt: new Date(now) } } });
    return this.create(userId, randomUUID(), familyExpiresAt);
  }

  /** Validates a presented token and replaces it. Throws 401 when it cannot be used. */
  async rotate(token: string): Promise<Rotation> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashOf(token) } });
    const now = new Date();
    if (!row || row.revokedAt || row.expiresAt <= now || row.familyExpiresAt <= now) {
      throw new UnauthorizedException(SESSION_ENDED());
    }

    if (!row.usedAt) {
      // Claim it atomically: of two simultaneous requests only one rotates.
      const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
      if (claimed.count === 1) {
        const next = await this.create(row.userId, row.familyId, row.familyExpiresAt);
        return { userId: row.userId, familyId: row.familyId, next };
      }
      row.usedAt = now; // lost the race: the other request rotated it a moment ago
    }

    const sinceReplaced = (now.getTime() - row.usedAt.getTime()) / 1000;
    if (sinceReplaced <= env().REFRESH_REUSE_GRACE_SECONDS) {
      return { userId: row.userId, familyId: row.familyId };
    }

    // A replaced token came back long after: someone kept a copy.
    await this.revokeFamily(row.familyId);
    this.logger.warn(`Refresh token reuse detected: sign-in ${row.familyId} of user ${row.userId} revoked`);
    throw new UnauthorizedException(SESSION_ENDED());
  }

  /** Ends the sign-in this token belongs to (sign-out). Unknown tokens are ignored. */
  async revoke(token: string): Promise<void> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashOf(token) }, select: { familyId: true } });
    if (row) await this.revokeFamily(row.familyId);
  }

  /**
   * Ends the user's sign-ins on every other device. The one `token` belongs
   * to goes on; without a usable token, all of them end.
   */
  async revokeOthers(userId: string, token: string | undefined): Promise<void> {
    const current = token
      ? await this.prisma.refreshToken.findFirst({ where: { tokenHash: hashOf(token), userId }, select: { familyId: true } })
      : null;
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null, ...(current ? { familyId: { not: current.familyId } } : {}) },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async create(userId: string, familyId: string, familyExpiresAt: Date): Promise<IssuedRefreshToken> {
    const token = randomBytes(32).toString('base64url');
    const idle = new Date(Date.now() + env().REFRESH_TOKEN_DAYS * DAY_MS);
    const expiresAt = idle < familyExpiresAt ? idle : familyExpiresAt;
    await this.prisma.refreshToken.create({ data: { userId, familyId, tokenHash: hashOf(token), expiresAt, familyExpiresAt } });
    return { token, expiresAt };
  }
}

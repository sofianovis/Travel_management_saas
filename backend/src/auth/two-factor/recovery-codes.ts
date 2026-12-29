/**
 * Recovery codes: ten one-use codes, shown once when two-step sign-in is
 * turned on, for signing in when the phone is lost. Each is 10 characters
 * (50 random bits) from an alphabet without look-alikes (no 0/O, no 1/I),
 * written XXXXX-XXXXX. Only an HMAC of each is stored (key: keys.ts), so the
 * database alone does not give them away.
 */
import { createHmac, randomBytes } from 'node:crypto';

export const RECOVERY_CODE_COUNT = 10;
/** 32 characters: one random byte masked to 5 bits picks one evenly. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const LENGTH = 10;

/** A fresh set of codes, as the user writes them down. */
export function newRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = [...randomBytes(LENGTH)].map((byte) => ALPHABET[byte & 31]).join('');
    return `${chars.slice(0, LENGTH / 2)}-${chars.slice(LENGTH / 2)}`;
  });
}

/** What the user typed, without dashes, spaces or case; null when it cannot be a recovery code. */
export function normalizeRecoveryCode(input: string): string | null {
  const clean = input.toUpperCase().replace(/[\s-]/g, '');
  return clean.length === LENGTH && [...clean].every((char) => ALPHABET.includes(char)) ? clean : null;
}

/** The stored form of a normalized code. */
export const hashRecoveryCode = (normalized: string, key: Buffer): string => createHmac('sha256', key).update(normalized).digest('hex');

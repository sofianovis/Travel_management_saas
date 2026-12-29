/**
 * Everything two-step sign-in keeps secret, derived from TWO_FACTOR_KEY
 * (src/config/env.ts), one key per use so that none can stand in for another:
 *
 * - `secret`: encrypts the phone app secrets in the database (AES-256-GCM),
 *   so a copy of the database alone does not give the codes away;
 * - `ticket`: signs the 5-minute ticket between the password and the code,
 *   which can therefore never pass as a session token (signed with JWT_SECRET);
 * - `recovery`: keys the hashes of the recovery codes.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';

export type KeyUse = 'secret' | 'ticket' | 'recovery';

/** A 32-byte key for one use (HKDF-SHA256). Pure, for the tests. */
export const deriveKey = (base: string, use: KeyUse): Buffer =>
  Buffer.from(hkdfSync('sha256', base, 'elnouzalaa', `two-factor/${use}`, 32));

const cache = new Map<KeyUse, Buffer>();

/** The key for one use, from the validated environment. */
export function twoFactorKey(use: KeyUse): Buffer {
  let key = cache.get(use);
  if (!key) cache.set(use, (key = deriveKey(env().TWO_FACTOR_KEY, use)));
  return key;
}

/** Marks the format, so the encryption can change one day without guessing. */
const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Encrypts a phone app secret for storage: "v1.<base64url of iv, tag and ciphertext>". */
export function sealSecret(secret: Buffer, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')}`;
}

/** The reverse of sealSecret. Throws when the value was altered or the key changed. */
export function openSecret(sealed: string, key: Buffer): Buffer {
  const [version, payload] = sealed.split('.');
  if (version !== VERSION || !payload) throw new Error('Unknown secret format');
  const bytes = Buffer.from(payload, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, IV_BYTES));
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
}

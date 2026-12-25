import { deriveKey, openSecret, sealSecret } from './keys.js';
import { hashRecoveryCode, newRecoveryCodes, normalizeRecoveryCode, RECOVERY_CODE_COUNT } from './recovery-codes.js';
import { base32Decode, base32Encode, hotp, matchTotp, newTotpSecret, otpauthUri, totpStep } from './totp.js';

/** The secret of the RFC 4226 and RFC 6238 test values (SHA-1). */
const RFC_SECRET = Buffer.from('12345678901234567890');

describe('phone app codes (RFC 4226 / 6238)', () => {
  it('HOTP gives the RFC 4226 values', () => {
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    expect(expected.map((_, counter) => hotp(RFC_SECRET, counter))).toEqual(expected);
  });

  it('TOTP gives the RFC 6238 SHA-1 values (8 digits there, as the RFC prints them)', () => {
    const vectors: [number, string][] = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
      [2000000000, '69279037'],
      [20000000000, '65353130'],
    ];
    for (const [seconds, code] of vectors) expect(hotp(RFC_SECRET, totpStep(new Date(seconds * 1000)), 8)).toBe(code);
  });

  it('base32: the RFC secret, and any secret round-trips', () => {
    expect(base32Encode(RFC_SECRET)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode('gezd gnbv gy3t qojq gezd gnbv gy3t qojq')).toEqual(RFC_SECRET);
    const secret = newTotpSecret();
    expect(secret).toHaveLength(20);
    expect(base32Decode(base32Encode(secret))).toEqual(secret);
    expect(() => base32Decode('ABC1')).toThrow();
  });

  it('accepts the code of now and of the steps on either side, nothing further', () => {
    const now = new Date(1_800_000_000_000);
    const step = totpStep(now);
    expect(matchTotp(RFC_SECRET, hotp(RFC_SECRET, step), now)).toBe(step);
    expect(matchTotp(RFC_SECRET, hotp(RFC_SECRET, step - 1), now)).toBe(step - 1);
    expect(matchTotp(RFC_SECRET, hotp(RFC_SECRET, step + 1), now)).toBe(step + 1);
    expect(matchTotp(RFC_SECRET, hotp(RFC_SECRET, step - 2), now)).toBeNull();
    expect(matchTotp(RFC_SECRET, hotp(RFC_SECRET, step + 2), now)).toBeNull();
    expect(matchTotp(RFC_SECRET, '12345', now)).toBeNull();
    expect(matchTotp(RFC_SECRET, 'abcdef', now)).toBeNull();
  });

  it('the QR code holds the secret, the issuer and the account', () => {
    const uri = otpauthUri('GEZDGNBV', 'owner+1@agence.dz');
    expect(uri).toBe('otpauth://totp/Elnouzalaa:owner%2B1%40agence.dz?secret=GEZDGNBV&issuer=Elnouzalaa&algorithm=SHA1&digits=6&period=30');
  });
});

describe('stored secrets', () => {
  const key = deriveKey('k'.repeat(48), 'secret');

  it('one key per use, all different', () => {
    const base = 'k'.repeat(48);
    const keys = (['secret', 'ticket', 'recovery'] as const).map((use) => deriveKey(base, use).toString('hex'));
    expect(new Set(keys).size).toBe(3);
    expect(deriveKey(base, 'secret')).toHaveLength(32);
  });

  it('encrypts, reads back, and refuses an altered value or another key', () => {
    const secret = newTotpSecret();
    const sealed = sealSecret(secret, key);
    expect(sealed).toMatch(/^v1\.[\w-]+$/);
    expect(sealed).not.toContain(base32Encode(secret));
    expect(sealSecret(secret, key)).not.toBe(sealed); // a new IV each time
    expect(openSecret(sealed, key)).toEqual(secret);

    // One bit changed at the start of the iv, of the tag and of the ciphertext. Changing a
    // character of the text instead could, by chance, put back the one already there.
    for (const at of [0, 12, 28]) {
      const bytes = Buffer.from(sealed.slice(3), 'base64url');
      bytes.writeUInt8(bytes.readUInt8(at) ^ 1, at);
      const altered = `v1.${bytes.toString('base64url')}`;
      expect(altered).not.toBe(sealed);
      expect(() => openSecret(altered, key)).toThrow();
    }
    expect(() => openSecret(sealed, deriveKey('other'.repeat(10), 'secret'))).toThrow();
    expect(() => openSecret(`v2.${sealed.slice(3)}`, key)).toThrow(/format/);
  });
});

describe('recovery codes', () => {
  it('ten different codes, XXXXX-XXXXX, without look-alike characters', () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  });

  it('typed loosely, read the same; anything else is not a code', () => {
    expect(normalizeRecoveryCode(' abcde-fgh23 ')).toBe('ABCDEFGH23');
    expect(normalizeRecoveryCode('ABCDE FGH23')).toBe('ABCDEFGH23');
    expect(normalizeRecoveryCode('123456')).toBeNull();
    expect(normalizeRecoveryCode('ABCDE-FGH2O')).toBeNull(); // O is not in the alphabet
    expect(normalizeRecoveryCode('ABCDE-FGH234')).toBeNull();
  });

  it('stored as a keyed hash', () => {
    const key = deriveKey('k'.repeat(48), 'recovery');
    const hash = hashRecoveryCode('ABCDEFGH23', key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRecoveryCode('ABCDEFGH23', key)).toBe(hash);
    expect(hashRecoveryCode('ABCDEFGH23', deriveKey('other'.repeat(10), 'recovery'))).not.toBe(hash);
  });
});

/**
 * The whole reading, on drawn photos of invented passports (see
 * test/fixtures/passports/README.md): nothing real is ever used here.
 */
import { readFileSync } from 'node:fs';
import type { Worker as TextReader } from 'tesseract.js';
import type { PhotoReading } from './mrz.js';
import { openTextReader, readPassport } from './reader.js';

const photo = (name: string) => readFileSync(new URL(`../../test/fixtures/passports/${name}`, import.meta.url));
/** The line of a passport has two digits for the year of birth: which century depends on the day it is read. */
const TODAY = new Date('2026-12-22T12:00:00Z');
const values = (photo: PhotoReading | null) => photo && Object.fromEntries(Object.entries(photo.reading).map(([key, { value }]) => [key, value]));

describe('reading a photo', () => {
  let reader: TextReader;
  beforeAll(async () => { reader = await openTextReader(); }, 30_000);
  afterAll(() => reader?.terminate());

  it.each([
    ['tilted.jpg', ['GUERROUDJ', 'ZINEB', '840926256', '1940-12-28', '2031-03-06', 'female'], 0],
    ['dark-and-blurred.jpg', ['KACI', 'KHADIDJA', '605120086', '1982-01-05', '2029-11-19', 'female'], 0],
    ['on-its-side.jpg', ['TOUATI', 'ABDELKADER', '979411168', '1988-08-21', '2028-03-07', 'male'], 270],
    ['upside-down.jpg', ['BENALI', 'MOHAMMED EL AMINE', '303857029', '1980-01-21', '2035-02-10', 'male'], 180],
  ])('%s', async (name, [lastNameLatin, firstNameLatin, passport, dateOfBirth, passportExpiry, gender], turn) => {
    const result = await readPassport(reader, photo(name), TODAY);
    expect(values(result)).toEqual({ lastNameLatin, firstNameLatin, passport, nationality: 'DZA', dateOfBirth, passportExpiry, gender });
    const { passport: number, dateOfBirth: birth, passportExpiry: expiry } = result!.reading;
    expect([number.trust, birth.trust, expiry.trust]).toEqual(['verified', 'verified', 'verified']);
    expect(result!.turn).toBe(turn);
  }, 20_000);

  it('does not trust a name partly hidden by a reflection', async () => {
    const result = await readPassport(reader, photo('reflection-on-the-name.jpg'));
    expect(result!.reading).toMatchObject({ passport: { value: '137010091', trust: 'verified' }, lastNameLatin: { trust: 'doubtful' } });
  }, 20_000);

  it('answers nothing for a page without its two lines', async () => {
    expect(await readPassport(reader, photo('without-its-lines.jpg'))).toBeNull();
  }, 20_000);

  it('refuses what is not a picture', async () => {
    await expect(readPassport(reader, Buffer.from('not a picture'))).rejects.toThrow();
  });
});

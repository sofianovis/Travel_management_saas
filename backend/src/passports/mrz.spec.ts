import { checkDigit, findMrzLines, readMrz, scoreLines, type MrzLines } from './mrz.js';

/** The specimen printed in ICAO 9303 part 4: the reference for the check digits. */
const SPECIMEN: MrzLines = {
  first: 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  second: 'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
  whole: true,
};
const TODAY = new Date('2026-12-22T12:00:00Z');

/** An invented Algerian passport, with right check digits unless changed afterwards. */
function lines({ names = 'HADJ<SAID<<FATIMA<ZOHRA', number = '123456789', birth = '850312', sex = 'F', expiry = '300405', optional = '' } = {}): MrzLines {
  const a = number + checkDigit(number);
  const b = birth + checkDigit(birth);
  const c = expiry + checkDigit(expiry) + optional.padEnd(15, '<');
  return { first: `P<DZA${names}`.padEnd(44, '<').slice(0, 44), second: `${a}DZA${b}${sex}${c}${checkDigit(a + b + c)}`, whole: true };
}
const values = (reading: ReturnType<typeof readMrz>) => Object.fromEntries(Object.entries(reading!).map(([key, { value }]) => [key, value]));
const trust = (reading: ReturnType<typeof readMrz>) => Object.fromEntries(Object.entries(reading!).map(([key, field]) => [key, field.trust]));

describe('the values of a passport', () => {
  it('reads the official specimen', () => {
    expect(scoreLines(SPECIMEN)).toBe(4);
    expect(values(readMrz(SPECIMEN, TODAY))).toEqual({
      lastNameLatin: 'ERIKSSON', firstNameLatin: 'ANNA MARIA', passport: 'L898902C3', nationality: 'UTO',
      dateOfBirth: '1974-08-12', passportExpiry: '2012-04-15', gender: 'female',
    });
  });

  it('verifies the number and the dates, and leaves the rest to compare', () => {
    const reading = readMrz(lines(), TODAY);
    expect(values(reading)).toEqual({
      lastNameLatin: 'HADJ SAID', firstNameLatin: 'FATIMA ZOHRA', passport: '123456789', nationality: 'DZA',
      dateOfBirth: '1985-03-12', passportExpiry: '2030-04-05', gender: 'female',
    });
    expect(trust(reading)).toEqual({
      lastNameLatin: 'compare', firstNameLatin: 'compare', passport: 'verified', nationality: 'compare',
      dateOfBirth: 'verified', passportExpiry: 'verified', gender: 'compare',
    });
  });

  it('puts a birth in the past: this century, or the last one', () => {
    const birth = (printed: string, today = TODAY) => readMrz(lines({ birth: printed }), today)!.dateOfBirth;
    expect(birth('260101').value).toBe('2026-01-01');
    expect(birth('270101').value).toBe('1927-01-01');
    // The day counts too: a baby born today, or someone who will be a hundred tomorrow.
    expect(birth('261222')).toEqual({ value: '2026-12-22', trust: 'verified' });
    expect(birth('261223')).toEqual({ value: '1926-12-23', trust: 'verified' });
    // "Today" is the day in Algeria: already the 23rd at 23:30 UTC.
    expect(birth('261223', new Date('2026-12-22T23:30:00Z')).value).toBe('2026-12-23');
  });
});

describe('what is wrong is said', () => {
  it('a misread digit makes that field doubtful, and only that one', () => {
    const right = lines();
    const reading = readMrz({ ...right, second: right.second.replace('123456789', '123456189') }, TODAY);
    expect(trust(reading)).toMatchObject({ passport: 'doubtful', dateOfBirth: 'verified', passportExpiry: 'verified' });
  });

  it('a date that does not exist is never given, even with a right check digit', () => {
    expect(readMrz(lines({ birth: '850231' }), TODAY)!.dateOfBirth).toEqual({ value: null, trust: 'doubtful' });
    expect(readMrz(lines({ expiry: '301399' }), TODAY)!.passportExpiry).toEqual({ value: null, trust: 'doubtful' });
  });

  it('a name too long for the passport line is doubtful: the passport itself cuts it', () => {
    const reading = readMrz(lines({ names: 'BENABDERRAHMANE<<MOHAMMED<EL<AMINE<ABDELKADER' }), TODAY)!;
    expect(reading.firstNameLatin.trust).toBe('doubtful');
    expect(reading.lastNameLatin).toEqual({ value: 'BENABDERRAHMANE', trust: 'compare' });
  });

  it('names are doubtful when the first line lost a letter: no check digit covers them', () => {
    const { first, second } = lines({ names: 'BENABDERRAHMANE<<LILIA' });
    const reading = readMrz(findMrzLines(`${first.replace('MA', '')}\n${second}`)!, TODAY)!;
    expect(reading.lastNameLatin).toEqual({ value: 'BENABDERRAHNE', trust: 'doubtful' });
    expect(reading.firstNameLatin.trust).toBe('doubtful');
    expect(reading.passport.trust).toBe('verified');
  });

  it('a missing name or sex is left empty', () => {
    const reading = readMrz(lines({ names: 'BENALI', sex: '<' }), TODAY)!;
    expect(reading.firstNameLatin).toEqual({ value: null, trust: 'doubtful' });
    expect(reading.gender).toEqual({ value: null, trust: 'doubtful' });
  });

  it('text with too few right check digits is not a passport', () => {
    const right = lines();
    expect(readMrz({ ...right, second: right.second.replace(/[1-9]/g, (d) => String((Number(d) % 9) + 1)) }, TODAY)).toBeNull();
  });
});

describe('finding the two lines in the text', () => {
  const found = lines();
  const { first, second } = found;

  it('takes the last pair, whatever is written above', () => {
    expect(findMrzLines(`REPUBLIQUE ALGERIENNE DEMOCRATIQUE ET POPULAIRE\nNom: HADJ SAID\n${first}\n${second}\n`)).toEqual(found);
  });

  it('ignores a speck before the first letter', () => {
    expect(findMrzLines(`1${first}\n${second}`)).toEqual(found);
  });

  it('puts right a digit read as a letter where only digits exist, and the reverse in names', () => {
    // O for 0 in the birth date and its neighbours, 5 for S and 1 for I in the names.
    const misread = second.slice(0, 13) + second.slice(13, 28).replaceAll('0', 'O').replaceAll('5', 'S') + second.slice(28);
    expect(findMrzLines(`${first.replace('SAID', '5A1D')}\n${misread}`)).toEqual(found);
  });

  it('keeps letters in a passport number: other countries have some', () => {
    expect(findMrzLines(`${SPECIMEN.first}\n${SPECIMEN.second}`)).toEqual(SPECIMEN);
  });

  it.each([[-2, second.replace('<<', '')], [3, second.replace('<', '<<<<')]])('repairs a line of fillers read %i too long or short', (_, line) => {
    expect(findMrzLines(`${first}\n${line}`)).toEqual(found);
  });

  it.each(['', 'BONJOUR', `${second}\n${first}`, 'P<DZAHADJ<SAID\n1234567897DZA'])('finds nothing in %j', (text) => {
    expect(findMrzLines(text)).toBeNull();
  });
});

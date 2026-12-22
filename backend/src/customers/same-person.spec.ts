import { maybeSamePerson, nameKey } from './same-person.js';

describe('nameKey', () => {
  it.each([
    ['KARIM BEN ALI', 'Ben-Ali  karim'],
    ['Zoé Hélène', 'HELENE ZOE'],
    ['أحمد بن علي', 'احمد بن علي'],
    ['فاطمة الزهراء', 'فاطمه الزهراء'],
    ['مُحَمَّد', 'محمد'],
    ['منى', 'مني'],
  ])('%s and %s are the same name', (a, b) => {
    expect(nameKey(a)).toBe(nameKey(b));
  });

  it('keeps different names apart, and a missing name is empty', () => {
    expect(nameKey('KARIM BENALI')).not.toBe(nameKey('KARIMA BENALI'));
    expect(nameKey(null)).toBe('');
    expect(nameKey(' - ')).toBe('');
  });
});

describe('maybeSamePerson', () => {
  const karim = { name: 'كريم بن علي', nameLatin: 'KARIM BENALI', phone: '0550 11 22 33', dateOfBirth: '1980-01-21' };

  it('the birth date decides when both are known, even with the same phone (a father and his son)', () => {
    expect(maybeSamePerson(karim, { nameLatin: 'BENALI Karim', dateOfBirth: '1980-01-21' })).toBe(true);
    expect(maybeSamePerson(karim, { ...karim, dateOfBirth: '2010-05-02' })).toBe(false);
  });

  it('then the phone, however it is written', () => {
    expect(maybeSamePerson(karim, { name: 'كريم بن علي', phone: '+213 550112233' })).toBe(true);
    expect(maybeSamePerson(karim, { name: 'كريم بن علي', phone: '0661000000' })).toBe(false);
  });

  it('then the name alone, but never two missing names', () => {
    expect(maybeSamePerson(karim, { name: 'كريم بن علي' })).toBe(true);
    expect(maybeSamePerson({ phone: '0550112233' }, { phone: '0550112233' })).toBe(false);
  });
});

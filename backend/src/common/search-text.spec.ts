import { describe, expect, it } from 'vitest';
import { fold, textMatcher } from './search-text.js';

const finds = (term: string, texts: Array<string | null>, phones: Array<string | null> = []) => textMatcher(term)(texts, phones);

describe('fold', () => {
  it('gives the usual spellings of a name the same letters', () => {
    for (const [a, b] of [['أسماء', 'اسماء'], ['إيمان', 'ايمان'], ['آدم', 'ادم'], ['ٱدم', 'ادم'], ['فاطمة', 'فاطمه'], ['منى', 'مني'], ['مُحَمَّد', 'محمد'], ['محـــمد', 'محمد'], ['Mourád', 'MOURAD'], ['٠٥٥', '055']])
      expect(fold(a)).toBe(fold(b));
  });

  it('keeps different names apart', () => expect(fold('سمير')).not.toBe(fold('سمية')));
});

describe('textMatcher', () => {
  it('finds a name without its hamza, and the words in any order', () => {
    expect(finds('اسماء', ['أسماء بن علي'])).toBe(true);
    expect(finds('علي أسماء', ['أسماء بن علي'])).toBe(true);
    expect(finds('ben-ali', ['Karim BEN ALI'])).toBe(true);
    expect(finds('أسماء حداد', ['أسماء بن علي'])).toBe(false);
  });

  it('finds words spread over several fields, and a part of a number', () => {
    expect(finds('تومي FARID', ['فريد تومي', 'FARID TOUMI'])).toBe(true);
    expect(finds('34567', ['فريد تومي', null, '234567162'])).toBe(true);
    expect(finds('ab 12-34', ['AB1234'])).toBe(true);
  });

  it('finds a phone however it is written', () => {
    for (const typed of ['0550112233', '0550 11 22', '+213 550 11 22 33', '00213550112233', '550-11', '٠٥٥٠ ١١'])
      for (const stored of ['0550 11 22 33', '+213550112233']) expect(finds(typed, ['سمير'], [stored]), `${typed} / ${stored}`).toBe(true);
    expect(finds('0660', ['سمير'], ['0550 11 22 33'])).toBe(false);
  });

  it('finds a part of a number as it is written, and nothing else', () => {
    expect(finds('021', [], ['021 45 67 89'])).toBe(true);
    expect(finds('021', [], ['+213 21 45 67 89'])).toBe(true);
    expect(finds('055', [], ['0550 11 22 33'])).toBe(true);
    expect(finds('2134', [], ['0550 21 34 56'])).toBe(true);
    expect(finds('213456', [], ['0661 45 60 00'])).toBe(false);
    expect(finds('22 33', [], ['0550 11 22 33'])).toBe(true);
  });

  it('does not take two digits for a phone, nor empty text for everything', () => {
    expect(finds('05', ['سمير'], ['0550 11 22 33'])).toBe(false);
    expect(finds('  ', ['سمير'])).toBe(false);
    expect(finds('--', ['سمير'], ['0550'])).toBe(false);
  });
});

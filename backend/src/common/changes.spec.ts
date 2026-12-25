import { describeChanges, moneyChange, textChange } from './changes.js';
import { inBoth, later } from './i18n/language.js';
import { money } from './money.js';

const price = later('السعر', 'prix');
const notes = later('الملاحظات', 'notes');

describe('old and new values for the activity log', () => {
  it('names each value that changed, in both languages', () => {
    const text = describeChanges('B-1', [moneyChange(price, money(100), money('150.5')), textChange(notes, 'a', null), moneyChange(price, 5, 5)]);
    expect(inBoth(text!)).toEqual({
      ar: 'B-1: السعر من 100 إلى 150.5 د.ج، الملاحظات من «a» إلى فارغ',
      fr: 'B-1\u00a0: prix de 100 à 150.5 DA, notes de «\u00a0a\u00a0» à vide',
    });
  });

  it('says nothing when nothing changed: 100 is 100.00, no price is 0, no text is an empty one', () => {
    expect(
      describeChanges('B-1', [moneyChange(price, money('100.00'), 100), moneyChange(price, null, 0), textChange(notes, null, ''), textChange(notes, price, price)]),
    ).toBeNull();
  });
});

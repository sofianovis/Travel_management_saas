import { say, type Text } from './i18n/language.js';
import { money, type MoneyInput } from './money.js';

/**
 * Old and new values for the activity log (phase 1, piece 1): whoever reads
 * "price changed" must also see from what, to what.
 */

/** One value that changed, as a sentence; null when it did not. */
type Change = Text | null;

/** A price or cost. A price never set (null) reads as 0, which means the same. */
export function moneyChange(label: Text, before: MoneyInput | null, after: MoneyInput | null): Change {
  const [from, to] = [money(before ?? 0), money(after ?? 0)];
  if (from.eq(to)) return null;
  return () => say(`${label()} من ${from} إلى ${to} د.ج`, `${label()} de ${from} à ${to} DA`);
}

/** A text typed or chosen by staff; pass functions for values named in both languages. */
export function textChange(label: Text, before: string | Text | null, after: string | Text | null): Change {
  const read = (value: string | Text | null) => (typeof value === 'function' ? value() : value) || null;
  if (read(before) === read(after)) return null;
  const quote = (value: string | Text | null) => {
    const text = read(value);
    return text ? say(`«${text}»`, `« ${text} »`) : say('فارغ', 'vide');
  };
  return () => say(`${label()} من ${quote(before)} إلى ${quote(after)}`, `${label()} de ${quote(before)} à ${quote(after)}`);
}

/** "B-2026-0001 (Amine): price from … to …, cost from … to …"; null when nothing changed. */
export function describeChanges(subject: string, changes: Change[]): Change {
  const real = changes.filter((change) => change !== null);
  if (real.length === 0) return null;
  return () => `${subject}${say(':', ' :')} ${real.map((change) => change()).join(say('، ', ', '))}`;
}

import { ConflictException } from '@nestjs/common';
import type { MoneyInput } from '../common/money.js';
import { money } from '../common/money.js';
import { say } from '../common/i18n/language.js';

/**
 * Whoever cancels a booking decides what happens to the money their page
 * showed. If a colleague received or gave back some since, that money would
 * become a fee without anyone choosing it: refused, and the page reloads.
 * `shown` is left out by clients that did not show an amount.
 */
export function assertPaidAsShown({ reference, paidAmount }: { reference: string; paidAmount: MoneyInput }, shown?: number): void {
  if (shown === undefined || money(paidAmount).eq(shown)) return;
  throw new ConflictException(say(
    `تغيّر المبلغ المدفوع على الحجز ${reference} منذ فتح النافذة: المدفوع الآن ${paidAmount} د.ج. أغلق النافذة وأعد المحاولة.`,
    `Le montant payé sur la réservation ${reference} a changé depuis l’ouverture de la fenêtre : ${paidAmount} DA maintenant. Fermez-la et recommencez.`,
  ));
}

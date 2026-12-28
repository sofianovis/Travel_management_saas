import { ForbiddenException } from '@nestjs/common';
import { later, say, type Text } from '../i18n/language.js';
import { isAgencyAdmin, Role } from './roles.js';

/**
 * What a staff member may do beyond the daily work (phase 1, piece 3).
 *
 * Everyone keeps the daily work: customers, bookings, payments received,
 * their own till, debts to collect, visas and rooms. Agency details,
 * branches and staff accounts stay reserved to admins (@AdminOnly).
 *
 * Stored in `User.rights` (a database CHECK lists exactly these keys,
 * see prisma/MIGRATIONS.md), read only when `User.customRights` is true:
 * otherwise the role's defaults apply, so a right added later reaches
 * everyone who was never customised. Admins have every right, always. The server enforces each one: hiding a button on the
 * page is only a convenience.
 */
export const RIGHTS = [
  /** Lower a price already partly paid, sell below cost or below the Umrah programme's price. */
  'price.discount',
  /** Accept an Umrah booking that pays less than the programme's deposit. */
  'deposit.waive',
  /** Let an Umrah customer pay after the programme's balance date. */
  'payment.extend',
  /** Make an ordinary booking for a customer on the blacklist. */
  'banned.accept',
  /** Cancel a customer's payment recorded by mistake; its author may do it alone while their till is open. */
  'payment.cancel',
  /** Give money back: refunds, cancellations and withdrawals with a refund. Within `refundLimit` per day. */
  'money.refund',
  /** Record an expense in the journal. */
  'expense.record',
  /** See the whole branch's journal and tills; otherwise only the entries one wrote and one's own tills. */
  'journal.all',
  /** See the cost of a booking or journal entry (the `cost` field). */
  'booking.cost',
  /** See profits and Umrah costs (the finance report, a programme's costs). */
  'profit.view',
  /** Create and change Umrah programmes (prices, dates, opening and closing registration). */
  'umrah.manage',
  /** Export lists to a file; every export is logged. */
  'list.export',
  /** Create many customers at once, from passport photos or an Excel file; every import is logged. */
  'list.import',
  /** Read the branch's activity log (admins: the whole agency's). */
  'activity.read',
  /** Void an entry typed on the finance page. */
  'entry.void',
  /** Delete a record that never had money on it (customer, booking, programme). */
  'record.delete',
] as const;

export type Right = (typeof RIGHTS)[number];

/** What each staff role starts with; the admin may then tick or untick any right for one person. */
export const ROLE_RIGHTS: Record<typeof Role.BranchManager | typeof Role.Employee, readonly Right[]> = {
  [Role.BranchManager]: RIGHTS.filter((right) => right !== 'entry.void' && right !== 'record.delete'),
  [Role.Employee]: ['booking.cost'],
};

/** Names of the rights in messages and in the activity log. */
export const RIGHT_NAMES: Record<Right, Text> = {
  'price.discount': later('تخفيض سعر مدفوع جزئياً أو البيع تحت التكلفة أو تحت سعر البرنامج', 'baisser un prix déjà en partie payé, vendre sous le coût ou sous le prix du programme'),
  'deposit.waive': later('قبول حجز عمرة بأقل من العربون', 'accepter une réservation Omra sans l’acompte complet'),
  'payment.extend': later('تأجيل الدفع إلى ما بعد آخر أجل', 'accorder un paiement après la date limite'),
  'banned.accept': later('الحجز لعميل مدرج في القائمة السوداء', 'réserver pour un client de la liste noire'),
  'payment.cancel': later('إلغاء دفعة سُجّلت خطأً', 'annuler un paiement saisi par erreur'),
  'money.refund': later('إرجاع المال للعميل (دفعة، إلغاء، انسحاب)', 'rendre de l’argent (remboursement, annulation, désistement)'),
  'expense.record': later('تسجيل المصروفات', 'enregistrer des dépenses'),
  'journal.all': later('رؤية كل الحركات المالية وصناديق الفرع', 'voir tout le journal et les caisses de la succursale'),
  'booking.cost': later('رؤية تكلفة الحجز', 'voir le coût d’une réservation'),
  'profit.view': later('رؤية الأرباح وتكاليف العمرة', 'voir les bénéfices et les coûts Omra'),
  'umrah.manage': later('إنشاء برامج العمرة وتعديلها', 'créer et modifier les programmes Omra'),
  'list.export': later('تصدير القوائم', 'exporter les listes'),
  'list.import': later('استيراد القوائم', 'importer des listes'),
  'activity.read': later('قراءة سجل النشاط', 'lire le journal d’activité'),
  'entry.void': later('إلغاء حركة مالية', 'annuler une écriture'),
  'record.delete': later('حذف سجل بلا أموال', 'supprimer un dossier sans argent'),
};

/**
 * The rights a user really has: every right for admins, otherwise their own
 * list, or their role's when they were never customised. Unknown keys (a
 * right removed in a later version) are dropped.
 */
export function effectiveRights(user: { role: string; rights: readonly string[]; customRights: boolean }): Right[] {
  if (isAgencyAdmin(user)) return [...RIGHTS];
  const listed = user.customRights ? user.rights : (ROLE_RIGHTS[user.role as keyof typeof ROLE_RIGHTS] ?? []);
  return RIGHTS.filter((right) => listed.includes(right));
}

/** Whether the signed-in user has this right. */
export const can = (user: { rights: readonly Right[] }, right: Right) => user.rights.includes(right);

/** The refusal of an action the user has no right to, naming the right so they know what to ask for. */
export function missingRight(right: Right) {
  const name = RIGHT_NAMES[right];
  return new ForbiddenException(
    say(`ليست لديك صلاحية: ${name()}. اطلبها من مدير الوكالة.`, `Droit manquant : ${name()}. Demandez-le à l’administrateur de l’agence.`),
  );
}

/** Throws 403 unless the user has the right. */
export function assertRight(user: { rights: readonly Right[] }, right: Right) {
  if (!can(user, right)) throw missingRight(right);
}

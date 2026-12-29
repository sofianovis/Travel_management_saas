import { BadRequestException } from '@nestjs/common';
import { Money, ZERO } from '../common/money.js';
import { addDays } from '../common/dates.js';
import { later, say, type Text } from '../common/i18n/language.js';

/**
 * The finance ledger's vocabulary and the rules that need no database. Pure
 * functions, so they are tested on their own (finance-rules.spec.ts).
 *
 * Values are stored as English keys (the page shows Arabic labels) and
 * guarded by database CHECKs that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts).
 */

export const TRANSACTION_TYPES = ['income', 'expense'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Income and expense categories. The report groups by them. */
export const INCOME_CATEGORIES = ['flight_sales', 'hotel_sales', 'visa_sales', 'transport_sales', 'umrah_sales', 'other_income'] as const;
export const EXPENSE_CATEGORIES = ['supplier_payments', 'operating_costs', 'salaries', 'marketing', 'refunds', 'other_expense'] as const;
export const TRANSACTION_CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES] as const;
export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number];
export const REFUND_CATEGORY = 'refunds' satisfies TransactionCategory;

/** Names used in the activity log, the same as on the page. */
const CATEGORY_NAMES: Record<TransactionCategory, Text> = {
  flight_sales: later('مبيعات طيران', 'Ventes de billets d’avion'),
  hotel_sales: later('مبيعات فنادق', 'Ventes d’hôtels'),
  visa_sales: later('خدمات تأشيرة', 'Services de visa'),
  transport_sales: later('مبيعات نقل', 'Ventes de transport'),
  umrah_sales: later('حج وعمرة', 'Hadj et Omra'),
  other_income: later('مقبوضات أخرى', 'Autres encaissements'),
  supplier_payments: later('الدفع للموردين', 'Paiements aux fournisseurs'),
  operating_costs: later('مصروفات تشغيلية', 'Charges d’exploitation'),
  salaries: later('رواتب وأجور', 'Salaires'),
  marketing: later('تسويق وإعلانات', 'Marketing et publicité'),
  refunds: later('إرجاع المال للعميل', 'Remboursements aux clients'),
  other_expense: later('مصروفات أخرى', 'Autres dépenses'),
};
export const categoryName = (category: string): string => CATEGORY_NAMES[category as TransactionCategory]?.() ?? category;

export const PAYMENT_METHODS = ['Cash', 'CIB', 'BaridiMob', 'Bank Transfer', 'Cheque'] as const;

/**
 * - confirmed: the money moved; the only status counted in totals.
 * - pending: a cheque or transfer received, not cleared by the bank yet.
 * - bounced: that money never came (refused, or handed back).
 * - voided: a manual entry made by mistake, with the reason in `statusNote`.
 */
export const TRANSACTION_STATUSES = ['confirmed', 'pending', 'bounced', 'voided'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/** Where an entry comes from: typed on the finance page, or written by a booking. */
export const LEDGER_SOURCES = ['manual', 'booking', 'umrah'] as const;
export type LedgerSource = (typeof LEDGER_SOURCES)[number];

/** Entries in this shape are the only ones that count in totals. */
export const COUNTED = { status: 'confirmed' } as const;

export const categoriesOf = (type: string): readonly string[] => (type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);

/**
 * The status a new entry starts with. A cheque received always waits for the
 * bank (decided 2026-12-16); staff may also mark a transfer as waiting. Cash
 * in hand and money paid out are never "waiting".
 */
export function initialStatus(type: string, method: string, requested?: string): 'confirmed' | 'pending' {
  if (type === 'income' && method === 'Cheque') return 'pending';
  if (requested !== 'pending') return 'confirmed';
  if (type !== 'income' || method === 'Cash') {
    throw new BadRequestException(say(
      'حالة الانتظار خاصة بالمقبوضات عبر البنك أو الشيكات',
      'L’état « à encaisser » ne concerne que les encaissements par banque ou par chèque',
    ));
  }
  return 'pending';
}

/** One line of a grouped sum: confirmed entries by type and something else. */
interface SumRow {
  type: string;
  _sum: { amount: Money | null };
}

/** Income, expenses and what is left, over grouped sums. */
export function totalsOf(rows: readonly SumRow[]) {
  const sum = (type: TransactionType) => rows.filter((r) => r.type === type).reduce((total, r) => total.plus(r._sum.amount ?? 0), ZERO);
  const income = sum('income');
  const expense = sum('expense');
  return { income, expense, net: income.minus(expense) };
}

/** Where the money sits. CIB cards, transfers and cleared cheques all reach the bank account. */
export function balancesOf(rows: ReadonlyArray<SumRow & { method: string }>) {
  const net = (...methods: string[]) => totalsOf(rows.filter((r) => methods.includes(r.method))).net;
  return { cash: net('Cash'), bank: net('CIB', 'Bank Transfer', 'Cheque'), baridiMob: net('BaridiMob') };
}

export const OVERVIEW_PERIODS = ['all', 'month', 'week', 'today'] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];

/** First day of the dashboard's period, up to today; weeks start on Sunday. Undefined means no limit. */
export function periodStart(period: OverviewPeriod, today: string): string | undefined {
  if (period === 'all') return undefined;
  if (period === 'today') return today;
  if (period === 'month') return `${today.slice(0, 7)}-01`;
  return addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
}

/** A report's period, both days included: it may not end before it starts. */
export function assertPeriod(from: string, to: string) {
  if (to < from) throw new BadRequestException(say(
    'تاريخ النهاية لا يمكن أن يسبق تاريخ البداية',
    'La date de fin ne peut pas précéder la date de début',
  ));
}

/** How a customer was reminded of what they owe. */
export const REMINDER_CHANNELS = ['call', 'whatsapp'] as const;
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number];

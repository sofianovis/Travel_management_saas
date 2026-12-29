import { Prisma } from '@prisma/client';

/**
 * Money (step 8, audit Q3). Amounts are numeric(14,2) in the database and
 * Prisma.Decimal in code, so sums and differences are exact. Never use
 * `+ - * >` on them: those coerce to floating point (or to strings). Use the
 * Decimal methods (`plus`, `minus`, `mul`, `gt`…) and `money()` to wrap a
 * plain number from a DTO. Responses turn them back into JSON numbers
 * (common/serialization).
 */
export type Money = Prisma.Decimal;

/** Anything Decimal accepts: number, numeric string or Decimal. */
export type MoneyInput = Prisma.Decimal.Value;

export const money = (value: MoneyInput): Money => new Prisma.Decimal(value);

export const ZERO: Money = money(0);

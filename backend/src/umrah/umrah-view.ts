import { Prisma } from '@prisma/client';
import { ZERO } from '../common/money.js';
import { bookingTotals } from './umrah-rules.js';

/** What a manifest line shows; personal details come from the pilgrim's own customer file. */
export const PILGRIM_INCLUDE = {
  customer: {
    select: {
      name: true,
      nameLatin: true,
      phone: true,
      whatsapp: true,
      gender: true,
      dateOfBirth: true,
      nationality: true,
      passport: true,
      passportExpiry: true,
    },
  },
} as const satisfies Prisma.PilgrimInclude;

export const BOOKING_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  createdBy: { select: { id: true, name: true } },
  pilgrims: { select: { price: true } },
  ledgerEntries: { where: { status: 'pending' }, select: { amount: true } },
} as const satisfies Prisma.UmrahBookingInclude;

type PilgrimRow = Prisma.PilgrimGetPayload<{ include: typeof PILGRIM_INCLUDE }>;
type BookingRow = Prisma.UmrahBookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;

/** One flat manifest line. `customer` is spread first: the pilgrim's own columns win. */
export const pilgrimView = ({ customer, ...pilgrim }: PilgrimRow) => ({ ...customer, ...pilgrim });

/**
 * A booking with its total, what is still due, how many places it holds, and
 * the part of `paidAmount` the bank has not cleared yet.
 */
export const bookingView = ({ pilgrims, ledgerEntries, ...booking }: BookingRow) => ({
  ...booking,
  ...bookingTotals({ ...booking, pilgrims }),
  places: pilgrims.length,
  pendingAmount: ledgerEntries.reduce((sum, entry) => sum.plus(entry.amount), ZERO),
});

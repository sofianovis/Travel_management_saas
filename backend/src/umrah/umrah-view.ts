import { Prisma } from '@prisma/client';
import { businessDate, dayOf } from '../common/dates.js';
import { ZERO, money } from '../common/money.js';
import { dueOf, type ExpectedPayment } from '../common/payment-due.js';
import { bookingTotals } from './umrah-rules.js';
import { scheduleOf } from './umrah-instalments.js';
import { balanceDue, bookingTerms, daysLeft, depositFor, withdrawalTerms, type CancellationRules } from './umrah-terms.js';

/** What a manifest line and a contract show; personal details come from the pilgrim's own customer file. */
export const PILGRIM_INCLUDE = {
  customer: {
    select: {
      name: true,
      nameLatin: true,
      // First and family names apart, the national number and the e-mail: typed on the ONPO and Nusuk sites.
      firstName: true,
      lastName: true,
      firstNameLatin: true,
      lastNameLatin: true,
      nin: true,
      email: true,
      fatherName: true,
      fatherNameLatin: true,
      grandfatherName: true,
      grandfatherNameLatin: true,
      profession: true,
      phone: true,
      whatsapp: true,
      contactName: true,
      contactPhone: true,
      gender: true,
      dateOfBirth: true,
      placeOfBirth: true,
      nationality: true,
      passport: true,
      passportIssue: true,
      passportExpiry: true,
      passportRenewing: true,
      passportExpected: true,
      meningitisDate: true,
      meningitisType: true,
      address: true,
      commune: true,
      wilaya: true,
      // What staff know before a mahram is chosen on the trip: the name typed on the file, and the family.
      mahramName: true,
      mahramRelation: true,
      familyId: true,
      familyRelation: true,
      // The face, printed on the badge. The passport and the certificate stay on the customer's
      // file: only when each was uploaded is said here.
      photoFileId: true,
      photoFile: { select: { createdAt: true } },
      passportFile: { select: { createdAt: true } },
      meningitisFile: { select: { createdAt: true } },
    },
  },
  contractSignedBy: { select: { name: true } },
  parentalConsentBy: { select: { name: true } },
  steps: { select: { step: true, state: true, number: true, date: true, changedBy: { select: { name: true } } } },
} as const satisfies Prisma.PilgrimInclude;

/** Booking after booking, as in the lists of the page. */
export const PILGRIM_ORDER = [{ booking: { createdAt: 'asc' } }, { customer: { name: 'asc' } }, { id: 'asc' }] satisfies Prisma.PilgrimOrderByWithRelationInput[];

export const BOOKING_INCLUDE = {
  // The payer signs the contract of a booking.
  customer: { select: { id: true, name: true, nameLatin: true, phone: true, passport: true, address: true, commune: true, wilaya: true } },
  createdBy: { select: { id: true, name: true } },
  package: { select: { departure: true, terms: true } },
  pilgrims: { select: { id: true, price: true } },
  ledgerEntries: { where: { status: 'pending' }, select: { amount: true } },
  instalments: { select: { dueOn: true, amount: true, withBalance: true } },
} as const satisfies Prisma.UmrahBookingInclude;

/** A room, with who sleeps in it. */
export const ROOM_SELECT = {
  id: true,
  stayId: true,
  position: true,
  roomType: true,
  number: true,
  places: { select: { pilgrimId: true } },
} as const satisfies Prisma.UmrahRoomSelect;

export const roomView = ({ places, ...room }: Prisma.UmrahRoomGetPayload<{ select: typeof ROOM_SELECT }>) => ({
  ...room,
  pilgrimIds: places.map(({ pilgrimId }) => pilgrimId),
});

type PilgrimRow = Prisma.PilgrimGetPayload<{ include: typeof PILGRIM_INCLUDE }>;
type BookingRow = Prisma.UmrahBookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;

/**
 * One flat manifest line. `customer` is spread first: the pilgrim's own columns win.
 * `mahramId` and `mahramRelation` are those of the trip; what the customer's file says is `mahramNote`.
 * `scans`: when each picture of the file was uploaded, null when it is not there.
 * `steps`: the follow-up by step (umrah-steps.ts); one that is not there was not started.
 */
export const pilgrimView = ({
  customer: { mahramName, mahramRelation, photoFile, passportFile, meningitisFile, ...customer },
  contractSignedBy,
  parentalConsentBy,
  steps,
  ...pilgrim
}: PilgrimRow) => ({
  ...customer,
  ...pilgrim,
  mahramNote: mahramName ? { name: mahramName, relation: mahramRelation } : null,
  scans: {
    photo: photoFile?.createdAt ?? null,
    passport: passportFile?.createdAt ?? null,
    vaccine: meningitisFile?.createdAt ?? null,
  },
  contractSignedBy: contractSignedBy?.name ?? null,
  parentalConsentBy: parentalConsentBy?.name ?? null,
  steps: Object.fromEntries(steps.map(({ step, changedBy, ...values }) => [step, { ...values, by: changedBy?.name ?? null }])),
});

/** What the payment dates of a booking are worked out from. */
type PlannedBooking = Pick<BookingRow, 'terms' | 'paidAmount' | 'cancellationFees' | 'createdAt' | 'instalments'> & {
  pilgrims: ReadonlyArray<Pick<BookingRow['pilgrims'][number], 'price'>>;
  package: BookingRow['package'];
};

/**
 * The terms a booking follows, its deposit, its last day to pay and its
 * instalments (umrah-instalments.ts). `expected` is what to ask the customer
 * for: the instalments, or everything before the departure when nothing gives
 * a date (decided 2026-12-24).
 */
export function bookingPlan({ pilgrims, package: { departure, terms: programme }, ...booking }: PlannedBooking, rules: CancellationRules) {
  const terms = bookingTerms(booking.terms, programme, rules);
  const deposit = depositFor(terms, pilgrims.map((p) => p.price));
  const bookedOn = businessDate(booking.createdAt);
  const balance = balanceDue(terms, departure, bookedOn);
  const { total } = bookingTotals({ ...booking, pilgrims: [...pilgrims] });
  const instalments = scheduleOf({ stored: booking.instalments, total, paid: booking.paidAmount, deposit, bookedOn, balance });
  const lastDay = dayOf(departure);
  const expected: ExpectedPayment[] =
    instalments.length > 0 || lastDay === null ? instalments : [{ dueOn: lastDay, amount: total, paid: money(booking.paidAmount) }];
  return { terms, deposit, balanceDue: balance, instalments, expected };
}

/**
 * A booking with its total, what is still due, how many places it holds, and
 * the part of `paidAmount` the bank has not cleared yet. With the terms it
 * follows: the deposit asked for, the day the balance is due, the
 * payment dates with what is late and what comes next, and what is kept from
 * each pilgrim who would withdraw today (`withdrawal`, null when the terms do
 * not say).
 */
export const bookingView = ({ ledgerEntries, ...row }: BookingRow, rules: CancellationRules) => {
  const { pilgrims, package: { departure }, ...booking } = row;
  const { expected, ...plan } = bookingPlan(row, rules);
  const today = businessDate();
  return {
    ...booking,
    ...bookingTotals({ ...booking, pilgrims }),
    places: pilgrims.length,
    pendingAmount: ledgerEntries.reduce((sum, entry) => sum.plus(entry.amount), ZERO),
    ...plan,
    ...dueOf(expected, today),
    withdrawal: withdrawalTerms({ ...booking, pilgrims }, plan.terms, daysLeft(departure, today)),
  };
};

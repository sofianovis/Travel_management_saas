import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { say } from '../common/i18n/language.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReminderChannel } from './finance-rules.js';

const SHOWN = { createdAt: true, channel: true, createdBy: { select: { id: true, name: true } } } as const satisfies Prisma.PaymentReminderSelect;

/** With a booking: the last time its customer was reminded. */
export const LAST_REMINDER = { select: SHOWN, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 1 } as const satisfies Prisma.GeneralBooking$remindersArgs;

type Reminder = Prisma.PaymentReminderGetPayload<{ select: typeof SHOWN }>;

/** As the page shows it: "reminded on 26/12 by Amine". Null: never. `by` is null once that person's account is gone. */
export const lastReminder = ([last]: Reminder[]) => (last ? { at: last.createdAt, channel: last.channel, by: last.createdBy } : null);

/**
 * Who was reminded of what they owe, when and by whom (docs/TODAY.md). Staff
 * say so after a call or a message: opening WhatsApp does not prove that
 * anything was sent.
 */
@Injectable()
export class PaymentRemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /** On a booking of either kind, in any branch of the agency: any may receive its money. */
  async record(bookingId: string, channel: ReminderChannel, { userId, agencyId, branchId }: AuthUser) {
    const which = { where: { id: bookingId, agencyId }, select: { reference: true, branchId: true } };
    const [booking, umrah] = await Promise.all([this.prisma.generalBooking.findFirst(which), this.prisma.umrahBooking.findFirst(which)]);
    const found = booking ?? umrah;
    if (!found) throw new NotFoundException(say('الحجز غير موجود', 'Réservation introuvable'));
    // In a transaction of its own, so that the same one sent twice is recorded once (docs/SAVING.md).
    const reminder = await this.prisma.$transaction(async (tx) =>
      tx.paymentReminder.create({
        data: { ...(booking ? { bookingId } : { umrahBookingId: bookingId }), channel, createdById: userId },
        select: SHOWN,
      }),
    );
    this.activity.record({ userId, agencyId, branchId: found.branchId ?? branchId ?? null }, 'تذكير بالدفع', () =>
      channel === 'call'
        ? say(`تذكير بالهاتف عن الحجز ${found.reference}`, `Rappel par téléphone pour la réservation ${found.reference}`)
        : say(`تذكير على واتساب عن الحجز ${found.reference}`, `Rappel par WhatsApp pour la réservation ${found.reference}`),
    );
    return lastReminder([reminder]);
  }
}

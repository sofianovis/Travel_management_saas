import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from './settings.service.js';

const ID = { select: { id: true } } as const;

/**
 * The first steps of a new agency, each done or not. Read from the records
 * themselves, so nothing is ticked by hand and nothing can disagree.
 */
@Injectable()
export class FirstStepsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async find(agencyId: string) {
    const [settings, branch, staff, customer, booking, umrahBooking] = await Promise.all([
      this.prisma.agencySettings.findUnique({ where: { agencyId }, select: { logoFileId: true } }),
      // Every agency starts with a main branch that has only a name.
      this.prisma.branch.findFirst({
        where: { agencyId, OR: [{ isMain: false }, { address: { gt: '' } }, { phone: { gt: '' } }] },
        ...ID,
      }),
      this.prisma.user.count({ where: { agencyId }, take: 2 }),
      this.prisma.customer.findFirst({ where: { agencyId }, ...ID }),
      this.prisma.generalBooking.findFirst({ where: { agencyId }, ...ID }),
      this.prisma.umrahBooking.findFirst({ where: { agencyId }, ...ID }),
    ]);
    return {
      logo: !!settings?.logoFileId,
      branch: !!branch,
      staff: staff > 1,
      customer: !!customer,
      booking: !!(booking ?? umrahBooking),
    };
  }

  async hide(agencyId: string) {
    // Creates the settings of an agency older than them.
    await this.settings.getSettings(agencyId);
    await this.prisma.agencySettings.update({ where: { agencyId }, data: { firstStepsHidden: true } });
  }
}

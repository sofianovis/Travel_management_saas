import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import { businessDate, dateOnly } from '../common/dates.js';
import { later, say, type Text } from '../common/i18n/language.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { StepChangeDto } from './dto/umrah-step.dto.js';
import { lockPackage } from './umrah-seats.js';
import { FOLLOW_UP_STEPS, NOT_STARTED, STEP_STATES, changeStep, sameStep, type StepValues } from './umrah-steps.js';
import { PILGRIM_INCLUDE, pilgrimView } from './umrah-view.js';

type Actor = { userId: string; agencyId: string; branchId: string | null };

/** Activity log. */
const ACTION = 'متابعة معتمر';
/** More names than this are counted. */
const NAMED = 5;
const STEP_NAMES: Record<(typeof FOLLOW_UP_STEPS)[number], Text> = {
  onpo: later('الديوان الوطني للحج والعمرة', 'ONPO'),
  insurance: later('التأمين', 'assurance'),
  nusuk: later('نسك', 'Nusuk'),
  visa: later('التأشيرة', 'visa'),
};
const STATE_NAMES: Record<(typeof STEP_STATES)[number], Text> = {
  todo: later('للإنجاز', 'à faire'),
  sent: later('مُرسل', 'envoyé'),
  done: later('تم', 'fait'),
  refused: later('مرفوض', 'refusé'),
};

/** The follow-up of the pilgrims of a programme: ONPO, insurance, Nusuk and visa. */
@Injectable()
export class UmrahStepsService {
  private readonly logger = new Logger(UmrahStepsService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  /**
   * Moves one step of one or many pilgrims of a programme. All or nothing;
   * those it does not change keep their date and name. Returns them all.
   */
  async change(packageId: string, { step, pilgrimIds, ...change }: StepChangeDto, actor: Actor) {
    const today = businessDate();
    const { pkg, moved, pilgrims } = await this.prisma.$transaction(async (tx) => {
      // Two people working on the same group wait for each other.
      const pkg = await lockPackage(tx, packageId, actor.agencyId);
      const rows = await tx.pilgrim.findMany({
        where: { packageId, id: { in: pilgrimIds } },
        select: { id: true, customer: { select: { name: true } }, steps: { where: { step }, select: { state: true, number: true, date: true } } },
      });
      if (rows.length !== pilgrimIds.length) throw new NotFoundException(say('المعتمر غير موجود في هذا البرنامج', 'Pèlerin introuvable dans ce programme'));

      const moved: string[] = [];
      for (const { id, customer, steps: [stored] } of rows) {
        const current: StepValues = stored ? { ...stored, date: stored.date && stored.date.toISOString().slice(0, 10) } : NOT_STARTED;
        const next = changeStep(current, change, today);
        if (change.date && next.state === 'todo') throw new BadRequestException(say(
          `لا يمكن تسجيل تاريخ لخطوة لم تبدأ بعد: ${customer.name}`,
          `Une étape à faire n’a pas encore de date : ${customer.name}`,
        ));
        if (sameStep(current, next)) continue;
        if (current.state !== next.state) moved.push(customer.name);
        const data = { ...next, date: dateOnly(next.date), changedById: actor.userId };
        await tx.pilgrimStep.upsert({
          where: { pilgrimId_step: { pilgrimId: id, step } },
          create: { pilgrimId: id, step, ...data },
          update: data,
        });
      }
      return { pkg, moved, pilgrims: await tx.pilgrim.findMany({ where: { id: { in: pilgrimIds } }, include: PILGRIM_INCLUDE }) };
    });
    if (moved.length > 0) this.log(actor, step, change.state!, moved, pkg.name);
    return pilgrims.map(pilgrimView);
  }

  private log(actor: Actor, step: string, state: string, names: string[], programme: string) {
    const what = STEP_NAMES[step as keyof typeof STEP_NAMES];
    const now = STATE_NAMES[state as keyof typeof STATE_NAMES];
    this.activityService
      .logAction(actor.userId, actor.agencyId, actor.branchId, ACTION, () => {
        const who = names.length > NAMED ? say(`عدد المعتمرين ${names.length}`, `${names.length} pèlerins`) : names.join(say('، ', ', '));
        return say(`${what()} (${now()}): ${who} - ${programme}`, `${what()} (${now()}) : ${who} - ${programme}`);
      })
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }
}

import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { say } from '../i18n/language.js';

/**
 * Checks a branch that is about to receive new work or staff: it must belong
 * to the agency and not be closed. Closed branches keep their records, which
 * stay readable, but nothing new is recorded in them.
 */
export async function assertOpenBranch(db: Pick<Prisma.TransactionClient, 'branch'>, branchId: string, agencyId: string): Promise<void> {
  const branch = await db.branch.findFirst({ where: { id: branchId, agencyId }, select: { name: true, closedAt: true } });
  // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
  if (!branch) throw new BadRequestException(say('الفرع غير موجود', 'Succursale introuvable'));
  if (branch.closedAt) throw new ConflictException(say(
    `الفرع «${branch.name}» مغلق. اختر فرعاً آخر أو أعد فتحه من الإعدادات.`,
    `La succursale « ${branch.name} » est fermée. Choisissez-en une autre ou rouvrez-la dans les paramètres.`,
  ));
}

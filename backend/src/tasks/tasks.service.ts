import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { say } from '../common/i18n/language.js';

/** A short personal list, not a project tool; also keeps the unpaged GET small. */
export const MAX_TASKS = 100;

const PUBLIC = { id: true, text: true, done: true, createdAt: true } as const;

/** A user's own quick tasks. Every query names the user, so nobody reaches another's. */
@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  /** What is left to do first, newest first. */
  findAll(userId: string) {
    return this.prisma.userTask.findMany({ where: { userId }, orderBy: [{ done: 'asc' }, { createdAt: 'desc' }], select: PUBLIC });
  }

  async create(userId: string, text: string) {
    if ((await this.prisma.userTask.count({ where: { userId } })) >= MAX_TASKS) {
      throw new ConflictException(say(
        `بلغت الحد الأقصى (${MAX_TASKS} مهمة). احذف المهام المنجزة أولاً.`,
        `Vous avez atteint le maximum (${MAX_TASKS} tâches). Supprimez d’abord les tâches terminées.`,
      ));
    }
    return this.prisma.userTask.create({ data: { userId, text }, select: PUBLIC });
  }

  async setDone(userId: string, id: string, done: boolean) {
    const { count } = await this.prisma.userTask.updateMany({ where: { id, userId }, data: { done } });
    if (count === 0) throw new NotFoundException(say('المهمة غير موجودة', 'Tâche introuvable'));
    return { id, done };
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.userTask.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException(say('المهمة غير موجودة', 'Tâche introuvable'));
    return { id };
  }
}

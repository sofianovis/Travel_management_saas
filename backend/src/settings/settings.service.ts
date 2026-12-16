import { Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';

/** Logo metadata returned with the settings; the image comes from GET /files/:id. */
const SETTINGS_FILES = { logoFile: { select: FILE_SUMMARY } } as const;
const DEFAULT_AGENCY_NAME = 'وكالة جديدة';

/** Names used in the activity log. Complete, so a new field cannot change unnoticed. */
const FIELD_LABELS: Record<keyof UpdateSettingsDto, string> = {
  agencyName: 'اسم الوكالة',
  phone: 'الهاتف',
  email: 'البريد الإلكتروني',
  address: 'العنوان',
  whatsapp: 'واتساب',
  facebookUrl: 'فيسبوك',
  instagramUrl: 'إنستغرام',
  workingHours: 'أوقات العمل',
  bankName: 'البنك',
  rib: 'رقم الحساب البنكي',
  bookingTerms: 'شروط الحجز',
  cancellationPolicy: 'سياسة الإلغاء',
  rc: 'السجل التجاري',
  nif: 'الرقم الجبائي',
  nis: 'رقم التعريف الإحصائي',
  nai: 'رقم المادة',
  logoFileId: 'الشعار',
  currency: 'العملة',
  monthlyTarget: 'الهدف الشهري',
};

/** The agency's own details. */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly filesService: FilesService,
    private readonly activity: ActivityService,
  ) {}

  async getSettings(agencyId: string) {
    const settings = await this.prisma.agencySettings.findUnique({ where: { agencyId }, include: SETTINGS_FILES });
    return (
      settings ??
      this.prisma.agencySettings.create({
        data: { agencyId, agencyName: DEFAULT_AGENCY_NAME },
        include: SETTINGS_FILES,
      })
    );
  }

  /** Upsert: agencies created before settings existed have no row yet. */
  async updateSettings(user: AuthUser, dto: UpdateSettingsDto) {
    const { agencyId } = user;
    const { logoFileId, ...fields } = dto;
    const current = await this.prisma.agencySettings.findUnique({ where: { agencyId } });
    const logo = await this.filesService.prepareLink(agencyId, 'agency_logo', logoFileId, current?.logoFileId ?? null);
    const settings = await this.prisma.agencySettings.upsert({
      where: { agencyId },
      update: { ...fields, logoFileId: logo.value },
      create: { ...fields, logoFileId: logo.value, agencyId, agencyName: dto.agencyName ?? DEFAULT_AGENCY_NAME },
      include: SETTINGS_FILES,
    });
    await this.filesService.discard([logo.replaced]);

    // Printed on contracts and receipts (and customers pay into the account), so changes are traced.
    const changed = (Object.keys(FIELD_LABELS) as Array<keyof UpdateSettingsDto>).filter(
      (key) => dto[key] !== undefined && String(settings[key] ?? '') !== String(current?.[key] ?? ''),
    );
    if (changed.length > 0) {
      this.activity.record(user, 'تعديل بيانات الوكالة', changed.map((key) => FIELD_LABELS[key]).join('، '));
    }
    return settings;
  }
}

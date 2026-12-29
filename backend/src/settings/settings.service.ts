import { Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { later, say, type Text } from '../common/i18n/language.js';
import { dateOnly } from '../common/dates.js';
import { PILGRIM_DOCUMENTS } from '../umrah/umrah-documents.js';
import { FOLLOW_UP_STEPS } from '../umrah/umrah-steps.js';
import { normalizeTerms, termsColumn } from '../umrah/umrah-terms.js';

/** Logo metadata returned with the settings; the image comes from GET /files/:id. */
const SETTINGS_FILES = { logoFile: { select: FILE_SUMMARY } } as const;
const DEFAULT_AGENCY_NAME = later('وكالة جديدة', 'Nouvelle agence');

/** Names used in the activity log. Complete, so a new field cannot change unnoticed. */
const FIELD_LABELS: Record<keyof UpdateSettingsDto, Text> = {
  agencyName: later('اسم الوكالة', 'nom de l’agence'),
  phone: later('الهاتف', 'téléphone'),
  email: later('البريد الإلكتروني', 'e-mail'),
  address: later('العنوان', 'adresse'),
  whatsapp: later('واتساب', 'WhatsApp'),
  facebookUrl: later('فيسبوك', 'Facebook'),
  instagramUrl: later('إنستغرام', 'Instagram'),
  workingHours: later('أوقات العمل', 'horaires d’ouverture'),
  bankName: later('البنك', 'banque'),
  rib: later('رقم الحساب البنكي', 'compte bancaire'),
  bookingTerms: later('شروط الحجز', 'conditions de réservation'),
  cancellationPolicy: later('سياسة الإلغاء', 'conditions d’annulation'),
  rc: later('السجل التجاري', 'registre de commerce'),
  nif: later('الرقم الجبائي', 'identification fiscale'),
  nis: later('رقم التعريف الإحصائي', 'identification statistique'),
  nai: later('رقم المادة', 'article d’imposition'),
  licenceNumber: later('رقم الرخصة', 'numéro de licence'),
  licenceCategory: later('صنف الرخصة', 'catégorie de licence'),
  licenceExpiry: later('تاريخ انتهاء الرخصة', 'fin de validité de la licence'),
  insuranceCompany: later('شركة التأمين', 'compagnie d’assurance'),
  insurancePolicy: later('رقم وثيقة التأمين', 'numéro de police d’assurance'),
  insuranceExpiry: later('تاريخ انتهاء التأمين', 'fin de validité de l’assurance'),
  logoFileId: later('الشعار', 'logo'),
  currency: later('العملة', 'devise'),
  monthlyTarget: later('الهدف الشهري', 'objectif mensuel'),
  cashWithoutTill: later('النقد دون صندوق مفتوح', 'espèces sans caisse ouverte'),
  childAgeLimit: later('سن الطفل', 'âge limite d’un enfant'),
  umrahTerms: later('شروط العمرة', 'conditions Omra'),
  cancellationBase: later('أساس نسبة الإلغاء', 'base du pourcentage d’annulation'),
  cancellationClaim: later('المطالبة بالمبلغ الناقص عند الإلغاء', 'réclamation du reste des frais d’annulation'),
  mahramRule: later('التنبيه عند غياب المحرم', 'alerte sans mahram'),
  pilgrimDocuments: later('وثائق ملف المعتمر', 'documents demandés aux pèlerins'),
  followUpSteps: later('خطوات متابعة المعتمر', 'étapes suivies pour les pèlerins'),
};

/** A choice in the order of its list, so the same choice always compares equal. */
const inOrder = (values: readonly string[], chosen: string[] | undefined) => chosen && values.filter((value) => chosen.includes(value));

/** A setting as text, to tell whether it changed. Both sides come from the database, so JSON keys are in the same order. */
const asText = (value: unknown) => (value !== null && typeof value === 'object' && !(value instanceof Date) ? JSON.stringify(value) : String(value ?? ''));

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
    if (settings) return settings;
    // An agency older than the settings: with a booking, it is past its first steps.
    const booked = { where: { agencyId }, select: { id: true } } as const;
    const [booking, umrahBooking] = await Promise.all([
      this.prisma.generalBooking.findFirst(booked),
      this.prisma.umrahBooking.findFirst(booked),
    ]);
    return this.prisma.agencySettings.create({
      data: { agencyId, agencyName: DEFAULT_AGENCY_NAME(), monthlyTarget: 0, firstStepsHidden: !!(booking ?? umrahBooking) },
      include: SETTINGS_FILES,
    });
  }

  async updateSettings(user: AuthUser, dto: UpdateSettingsDto) {
    const { agencyId } = user;
    const { logoFileId, licenceExpiry, insuranceExpiry, umrahTerms, pilgrimDocuments, followUpSteps, ...rest } = dto;
    const fields = {
      ...rest,
      licenceExpiry: dateOnly(licenceExpiry),
      insuranceExpiry: dateOnly(insuranceExpiry),
      umrahTerms: umrahTerms === undefined ? undefined : termsColumn(normalizeTerms(umrahTerms)),
      pilgrimDocuments: inOrder(PILGRIM_DOCUMENTS, pilgrimDocuments),
      followUpSteps: inOrder(FOLLOW_UP_STEPS, followUpSteps),
    };
    // Written first for an agency that has none.
    const current = await this.getSettings(agencyId);
    const logo = await this.filesService.prepareLink(agencyId, 'agency_logo', logoFileId, current.logoFileId);
    const settings = await this.prisma.agencySettings.update({
      where: { agencyId },
      data: { ...fields, logoFileId: logo.value },
      include: SETTINGS_FILES,
    });
    await this.filesService.discard([logo.replaced]);

    // Printed on contracts and receipts (and customers pay into the account), so changes are traced.
    const changed = (Object.keys(FIELD_LABELS) as Array<keyof UpdateSettingsDto>).filter(
      (key) => dto[key] !== undefined && asText(settings[key]) !== asText(current[key]),
    );
    if (changed.length > 0) {
      this.activity.record(user, 'تعديل بيانات الوكالة', () => changed.map((key) => FIELD_LABELS[key]()).join(say('، ', ', ')));
    }
    return settings;
  }
}

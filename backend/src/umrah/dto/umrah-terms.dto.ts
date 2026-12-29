import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsObject, IsOptional, ValidateBy, ValidateNested, type ValidationArguments } from 'class-validator';
import { OptionalWhole, RequiredAmount } from '../../common/validation/fields.js';
import { stack } from '../../common/validation/stack.js';
import { later } from '../../common/i18n/language.js';
import { PAYMENT_COUNT } from '../umrah-instalments.js';
import { BALANCE_DAYS, MAX_STEPS, SHARE_UNITS, STEP_DAYS, type CancellationStep, type Share } from '../umrah-terms.js';

/**
 * Payment terms and cancellation steps, sent whole: on a programme, and in
 * the agency's settings for the programmes to come.
 */

/** A percentage stops at 100. */
const WithinPercent = () =>
  ValidateBy({
    name: 'withinPercent',
    validator: {
      validate: (value: unknown, args?: ValidationArguments) => (args?.object as Share | undefined)?.unit !== 'percent' || Number(value) <= 100,
      defaultMessage: later('النسبة لا يمكن أن تتجاوز 100%', 'Un pourcentage ne peut pas dépasser 100 %'),
    },
  });

const UNIT_MESSAGE = later('اختر نسبة أو مبلغاً', 'Choisissez un pourcentage ou un montant');

export class DepositDto implements Share {
  @IsIn(SHARE_UNITS, { message: UNIT_MESSAGE }) unit: Share['unit'];

  @RequiredAmount(later('العربون', 'Acompte'), { positive: true })
  @WithinPercent()
  value: number;
}

export class CancellationStepDto implements CancellationStep {
  /** Fewer days than this before the departure; null or left out: from the booking on. */
  @OptionalWhole(STEP_DAYS, later(
    `عدد الأيام قبل الذهاب يجب أن يكون بين ${STEP_DAYS.min} و ${STEP_DAYS.max}`,
    `Nombre de jours avant le départ : entre ${STEP_DAYS.min} et ${STEP_DAYS.max}`,
  ))
  days: number | null;

  @IsIn(SHARE_UNITS, { message: UNIT_MESSAGE }) unit: Share['unit'];

  /** 0: nothing is kept yet. */
  @RequiredAmount(later('ما تحتفظ به الوكالة', 'Part gardée'))
  @WithinPercent()
  value: number;
}

const STEPS_MESSAGE = later('مراحل الإلغاء غير صالحة', 'Étapes d’annulation non valides');

export class UmrahTermsDto {
  @IsOptional()
  @IsObject({ message: later('العربون غير صالح', 'Acompte non valide') })
  @ValidateNested({ message: later('العربون غير صالح', 'Acompte non valide') })
  @Type(() => DepositDto)
  deposit?: DepositDto | null;

  @OptionalWhole(BALANCE_DAYS, later(
    `أجل دفع الباقي يجب أن يكون بين ${BALANCE_DAYS.min} و ${BALANCE_DAYS.max} يوماً قبل الذهاب`,
    `Échéance du solde : entre ${BALANCE_DAYS.min} et ${BALANCE_DAYS.max} jours avant le départ`,
  ))
  balanceDays?: number | null;

  /** Ignored without `balanceDays`, which dates the last one. */
  @OptionalWhole(PAYMENT_COUNT, later(
    `عدد الدفعات بعد العربون يجب أن يكون بين ${PAYMENT_COUNT.min} و ${PAYMENT_COUNT.max}`,
    `Nombre de paiements après l’acompte : entre ${PAYMENT_COUNT.min} et ${PAYMENT_COUNT.max}`,
  ))
  payments?: number | null;

  @IsOptional()
  @IsArray({ message: STEPS_MESSAGE })
  @ArrayMaxSize(MAX_STEPS, { message: later(`لا يمكن إدخال أكثر من ${MAX_STEPS} مراحل`, `Pas plus de ${MAX_STEPS} étapes`) })
  @ArrayUnique((step: CancellationStepDto | null) => step?.days ?? null, { message: later(
    'مرحلتان لهما عدد الأيام نفسه',
    'Deux étapes ont le même nombre de jours',
  ) })
  @ValidateNested({ each: true, message: STEPS_MESSAGE })
  @Type(() => CancellationStepDto)
  steps?: CancellationStepDto[];
}

/** Optional terms; null removes them. */
export const OptionalTerms = () => {
  const message = later('الشروط غير صالحة', 'Conditions non valides');
  return stack(IsOptional(), IsObject({ message }), ValidateNested({ message }), Type(() => UmrahTermsDto));
};

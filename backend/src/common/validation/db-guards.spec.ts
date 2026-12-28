import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Role } from '../auth/roles.js';
import { RIGHTS } from '../auth/rights.js';
import { LANGUAGES } from '../../auth/dto/language.dto.js';
import { PLAN_NAMES } from '../../system-admin/dto/agency-admin.dto.js';
import { BLOOD_TYPES, CUSTOMER_TYPES, GENDERS, MENINGITIS_TYPES } from '../../customers/dto/customer.dto.js';
import {
  PACKAGE_STATUSES,
  PILGRIM_KINDS,
  ROOM_TYPES,
  STAY_CITIES,
  STAY_DISTANCE,
  STAY_MEALS,
  STAY_NIGHTS,
  TRIP_DAY,
} from '../../umrah/dto/umrah.dto.js';
import { ARRIVAL_DAYS, FLIGHT_DIRECTIONS, FLIGHT_SEATS, MAX_LEGS } from '../../umrah/dto/umrah-flight.dto.js';
import { SEASONS } from '../../umrah/umrah-season.js';
import { PILGRIM_DOCUMENTS } from '../../umrah/umrah-documents.js';
import { CASH_RULES } from '../../shifts/till.js';
import { MAHRAM_RELATIONS, MAHRAM_RULES } from '../../umrah/umrah-mahram.js';
import { FOLLOW_UP_STEPS, STEP_STATES } from '../../umrah/umrah-steps.js';
import { CANCELLATION_BASES, CANCELLATION_CLAIMS } from '../../umrah/umrah-terms.js';
import { LEDGER_SOURCES, PAYMENT_METHODS, TRANSACTION_CATEGORIES, TRANSACTION_STATUSES, TRANSACTION_TYPES, REMINDER_CHANNELS } from '../../finance/finance-rules.js';
import { BOOKING_STATUSES, BOOKING_TYPES, PAYMENT_STATUSES } from '../../bookings/dto/booking.dto.js';
import { SHIFT_CLOSED, SHIFT_OPEN } from '../../shifts/till.js';
import { FILE_PURPOSES } from '../../files/file-types.js';
import { CHILD_AGE_LIMITS, LICENCE_CATEGORIES } from '../../settings/dto/update-settings.dto.js';
import { DOCUMENT_NUMBER_PATTERN, RIB_PATTERN, TIME_OF_DAY_PATTERN } from './fields.js';

/**
 * The database CHECK constraints (prisma/migrations, step 8) must allow
 * exactly what the API accepts: a value missing from a CHECK turns a valid
 * request into a 500, an extra one lets stale values in. Prisma does not know
 * about CHECKs, so this test is what keeps both sides in step.
 */
const EXPECTED: Record<string, readonly string[]> = {
  User_role_check: Object.values(Role),
  User_language_check: LANGUAGES,
  Agency_plan_check: PLAN_NAMES,
  Customer_type_check: CUSTOMER_TYPES,
  Customer_gender_check: GENDERS,
  Customer_bloodType_check: BLOOD_TYPES,
  UmrahPackage_status_check: PACKAGE_STATUSES,
  Pilgrim_roomType_check: ROOM_TYPES,
  Pilgrim_kind_check: PILGRIM_KINDS,
  UmrahStay_city_check: STAY_CITIES,
  UmrahStay_meals_check: STAY_MEALS,
  FinanceTransaction_type_check: TRANSACTION_TYPES,
  FinanceTransaction_category_check: TRANSACTION_CATEGORIES,
  FinanceTransaction_method_check: PAYMENT_METHODS,
  FinanceTransaction_status_check: TRANSACTION_STATUSES,
  GeneralBooking_type_check: BOOKING_TYPES,
  GeneralBooking_status_check: BOOKING_STATUSES,
  GeneralBooking_paymentStatus_check: PAYMENT_STATUSES,
  // Bookings store the ledger's own methods (step 14).
  GeneralBooking_paymentMethod_check: PAYMENT_METHODS,
  UmrahBooking_paymentMethod_check: PAYMENT_METHODS,
  TillShift_status_check: [SHIFT_OPEN, SHIFT_CLOSED],
  StoredFile_purpose_check: FILE_PURPOSES,
  FinanceTransaction_source_check: LEDGER_SOURCES,
  // Phase 1, piece 3: `rights <@ ARRAY[...]`.
  User_rights_check: RIGHTS,
  // Phase 1, piece 5.
  AgencySettings_licenceCategory_check: LICENCE_CATEGORIES,
  // Phase 2, piece 2, step C.
  AgencySettings_cancellationBase_check: CANCELLATION_BASES,
  AgencySettings_cancellationClaim_check: CANCELLATION_CLAIMS,
  // Phase 2, piece 3, step A.
  UmrahFlightLeg_direction_check: FLIGHT_DIRECTIONS,
  // Phase 2, piece 4.
  Customer_meningitisType_check: MENINGITIS_TYPES,
  AgencySettings_mahramRule_check: MAHRAM_RULES,
  Pilgrim_mahramRelation_check: MAHRAM_RELATIONS,
  AgencySettings_pilgrimDocuments_check: PILGRIM_DOCUMENTS,
  // Phase 2, piece 5.
  AgencySettings_followUpSteps_check: FOLLOW_UP_STEPS,
  PilgrimStep_step_check: FOLLOW_UP_STEPS,
  PilgrimStep_state_check: STEP_STATES,
  // Phase 2, piece 7.
  UmrahRoom_roomType_check: ROOM_TYPES,
  // Interface audit, piece 1, step B.
  AgencySettings_cashWithoutTill_check: CASH_RULES,
  // Piece 4, step A.
  PaymentReminder_channel_check: REMINDER_CHANNELS,
};
const TIME_CHECKS = [
  'UmrahPackage_departureTime_check',
  'UmrahPackage_returnTime_check',
  'UmrahFlightLeg_departureTime_check',
  'UmrahFlightLeg_arrivalTime_check',
];
/** Passport and national numbers, stored clean (phase 1, piece 2). */
const DOCUMENT_CHECKS = ['Customer_passport_check', 'Customer_nin_check'];
/** Numbers between two limits, by constraint: `Table_column_check`. */
const RANGES: Record<string, { min: number; max: number }> = {
  AgencySettings_childAgeLimit_check: CHILD_AGE_LIMITS,
  UmrahPackage_season_check: SEASONS,
  UmrahStay_nights_check: STAY_NIGHTS,
  UmrahStay_distance_check: STAY_DISTANCE,
  UmrahDay_day_check: TRIP_DAY,
  UmrahFlight_seats_check: FLIGHT_SEATS,
  UmrahFlight_season_check: SEASONS,
  UmrahFlightLeg_position_check: { min: 0, max: MAX_LEGS - 1 },
  UmrahFlightLeg_arrivalDays_check: ARRIVAL_DAYS,
};
/** Rules that are not a list of values: e2e covers them. */
const OTHER_CHECKS = [
  'Branch_main_open_check',
  'PaymentReminder_booking_check',
  'User_refundLimit_check',
  'User_twoFactor_check',
  'UmrahStay_otherCity_check',
  'AgencySettings_umrahTerms_check',
  'UmrahPackage_terms_check',
  'UmrahBooking_terms_check',
  'UmrahBooking_refundDue_check',
  'Customer_passportExpected_check',
  'Pilgrim_mahramId_check',
  'PilgrimStep_date_check',
  'UmrahInstalment_amount_check',
  'GeneralBooking_refundDue_check',
];

/** Latest definition of every CHECK constraint across the migrations, in order. */
function checksInMigrations(): Map<string, string> {
  const dir = join(process.cwd(), 'prisma', 'migrations');
  const checks = new Map<string, string>();
  for (const name of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8');
    for (const m of sql.matchAll(/DROP CONSTRAINT (?:IF EXISTS )?"(\w+)"/g)) checks.delete(m[1]);
    for (const m of sql.matchAll(/ADD CONSTRAINT "(\w+_check)"\s+CHECK \(([\s\S]*?)\);/g)) checks.set(m[1], m[2]);
  }
  return checks;
}

/** The values of `IN (...)`, or of `<@ ARRAY[...]` for a list column. */
const listIn = (expr: string) => {
  const inner = /IN \(([^)]*)\)|ARRAY\[([^\]]*)\]/.exec(expr)?.slice(1).find(Boolean) ?? '';
  return [...inner.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
};

describe('database value guards match the DTOs', () => {
  const checks = checksInMigrations();

  it.each(Object.entries(EXPECTED))('%s allows exactly the DTO values', (name, values) => {
    expect(checks.has(name)).toBe(true);
    expect([...listIn(checks.get(name)!)].sort()).toEqual([...values].sort());
  });

  it('time-of-day checks use the DTO pattern', () => {
    for (const name of TIME_CHECKS) expect(checks.get(name)).toContain(`'${TIME_OF_DAY_PATTERN.source}'`);
  });

  it('passport and national number checks use the DTO pattern', () => {
    for (const name of DOCUMENT_CHECKS) expect(checks.get(name)).toContain(`'${DOCUMENT_NUMBER_PATTERN.source}'`);
  });

  it('the bank account check uses the DTO pattern', () => {
    expect(checks.get('AgencySettings_rib_check')).toContain(`'${RIB_PATTERN.source}'`);
  });

  it.each(Object.entries(RANGES))('%s uses the DTO bounds', (name, { min, max }) => {
    expect(checks.get(name)).toBe(`"${name.split('_')[1]}" BETWEEN ${min} AND ${max}`);
  });

  it('every CHECK in the migrations is covered by this test', () => {
    expect([...checks.keys()].sort()).toEqual([...Object.keys(EXPECTED), ...TIME_CHECKS, ...DOCUMENT_CHECKS, 'AgencySettings_rib_check', ...Object.keys(RANGES), ...OTHER_CHECKS].sort());
  });
});

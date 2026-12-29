import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Role, AGENCY_ASSIGNABLE_ROLES } from '../auth/roles.js';
import { RIGHTS, ROLE_RIGHTS } from '../auth/rights.js';
import { EXPORTED_LISTS } from '../../activity/dto/activity.dto.js';
import { PROFIT_GROUPS } from '../../finance/profit-rules.js';
import { LICENCE_CATEGORIES } from '../../settings/dto/update-settings.dto.js';
import { PLAN_NAMES } from '../../system-admin/dto/agency-admin.dto.js';
import { BLOOD_TYPES, CUSTOMER_TYPES, GENDERS, MENINGITIS_TYPES } from '../../customers/dto/customer.dto.js';
import { PACKAGE_SORTS, PACKAGE_STATUSES, PILGRIM_KINDS, ROOM_TYPES, STAY_CITIES, STAY_MEALS } from '../../umrah/dto/umrah.dto.js';
import { PILGRIM_DOCUMENTS } from '../../umrah/umrah-documents.js';
import { CASH_RULES } from '../../shifts/till.js';
import { MAHRAM_RELATIONS, MAHRAM_RULES } from '../../umrah/umrah-mahram.js';
import { FOLLOW_UP_STEPS, STEP_STATES } from '../../umrah/umrah-steps.js';
import { CANCELLATION_BASES, CANCELLATION_CLAIMS, SHARE_UNITS } from '../../umrah/umrah-terms.js';
import { TRANSACTION_SORTS } from '../../finance/dto/finance.dto.js';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LEDGER_SOURCES,
  OVERVIEW_PERIODS,
  PAYMENT_METHODS,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from '../../finance/finance-rules.js';
import {
  BOOKING_SORTS,
  BOOKING_STATUSES,
  BOOKING_TYPES,
  DATE_FIELDS,
  OPEN_BOOKING_STATUSES,
  PAYMENT_STATUSES,
  PERIODS,
} from '../../bookings/dto/booking.dto.js';
import { FILE_PURPOSES } from '../../files/file-types.js';
import { RIB_PATTERN } from './fields.js';
import { DATE_ONLY_PATTERN, FIRST_DAY, LAST_DAY, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PHONE_PATTERN, RESERVED_SUBDOMAINS, SUBDOMAIN_PATTERN } from './rules.js';

/**
 * The frontend keeps its own copy of the coded values the API accepts
 * (frontend/src/lib/api/values.ts, roadmap step 12), for its forms and
 * types. This test fails when a list changes on one side only, so a new
 * status or method cannot reach the API without the forms knowing it, or
 * the reverse.
 *
 * The frontend file is loaded by path (it is outside the backend's
 * TypeScript project); vitest compiles it like any test import.
 */
const VALUES_FILE = join(process.cwd(), '..', 'frontend', 'src', 'lib', 'api', 'values.ts');

/** Backend list → name of the frontend export that must equal it. */
const EXPECTED: Record<string, readonly string[]> = {
  ROLES: Object.values(Role),
  AGENCY_ASSIGNABLE_ROLES,
  PLAN_NAMES,
  RIGHTS,
  BRANCH_MANAGER_RIGHTS: ROLE_RIGHTS[Role.BranchManager],
  EMPLOYEE_RIGHTS: ROLE_RIGHTS[Role.Employee],
  EXPORTED_LISTS,
  PROFIT_GROUPS,
  LICENCE_CATEGORIES,
  CUSTOMER_TYPES,
  GENDERS,
  BLOOD_TYPES,
  MENINGITIS_TYPES,
  BOOKING_TYPES,
  BOOKING_STATUSES,
  OPEN_BOOKING_STATUSES,
  BOOKING_PAYMENT_STATUSES: PAYMENT_STATUSES,
  BOOKING_SORTS,
  BOOKING_PERIODS: PERIODS,
  BOOKING_DATE_FIELDS: DATE_FIELDS,
  TRANSACTION_TYPES,
  /** Shared by the finance page and bookings. */
  PAYMENT_METHODS,
  TRANSACTION_STATUSES,
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  TRANSACTION_SORTS,
  OVERVIEW_PERIODS,
  LEDGER_SOURCES,
  PACKAGE_STATUSES,
  PACKAGE_SORTS,
  ROOM_TYPES,
  PILGRIM_KINDS,
  STAY_CITIES,
  STAY_MEALS,
  SHARE_UNITS,
  CANCELLATION_BASES,
  CANCELLATION_CLAIMS,
  MAHRAM_RULES,
  CASH_RULES,
  MAHRAM_RELATIONS,
  PILGRIM_DOCUMENTS,
  FOLLOW_UP_STEPS,
  STEP_STATES,
  FILE_PURPOSES,
};

describe('frontend value lists match the API', () => {
  let frontend: Record<string, readonly string[]>;

  beforeAll(async () => {
    expect(existsSync(VALUES_FILE), `missing ${VALUES_FILE}`).toBe(true);
    frontend = await import(pathToFileURL(VALUES_FILE).href);
  });

  it.each(Object.keys(EXPECTED))('%s', (name) => {
    expect(frontend[name], `frontend/src/lib/api/values.ts has no export ${name}`).toBeDefined();
    // Same values in the same order (the order is the order of the form options).
    expect([...frontend[name]]).toEqual([...EXPECTED[name]]);
  });

  it('the frontend has no list the API does not define', () => {
    expect(Object.keys(frontend).sort()).toEqual(Object.keys(EXPECTED).sort());
  });
});

/**
 * The frontend's forms (roadmap step 13) check a few rules before sending:
 * frontend/src/lib/forms/rules.ts must keep them equal to the API's.
 */
const RULES_FILE = join(process.cwd(), '..', 'frontend', 'src', 'lib', 'forms', 'rules.ts');
const TYPED_FILE = join(process.cwd(), '..', 'frontend', 'src', 'lib', 'forms', 'typed.ts');

describe('frontend form rules match the API', () => {
  let rules: Record<string, unknown>;
  let typed: Record<string, unknown>;

  beforeAll(async () => {
    expect(existsSync(RULES_FILE), `missing ${RULES_FILE}`).toBe(true);
    rules = await import(pathToFileURL(RULES_FILE).href);
    typed = await import(pathToFileURL(TYPED_FILE).href);
  });

  it('password lengths', () => {
    expect(rules.PASSWORD_MIN_LENGTH).toBe(PASSWORD_MIN_LENGTH);
    expect(rules.PASSWORD_MAX_LENGTH).toBe(PASSWORD_MAX_LENGTH);
  });

  it('subdomain pattern and reserved names', () => {
    expect(String(rules.SUBDOMAIN_PATTERN)).toBe(String(SUBDOMAIN_PATTERN));
    expect(rules.RESERVED_SUBDOMAINS).toEqual(RESERVED_SUBDOMAINS);
  });

  it('phone, bank account and date patterns', () => {
    expect(String(rules.RIB_PATTERN)).toBe(String(RIB_PATTERN));
    expect(String(rules.PHONE_PATTERN)).toBe(String(PHONE_PATTERN));
    expect(String(rules.DATE_ONLY_PATTERN)).toBe(String(DATE_ONLY_PATTERN));
    expect([typed.FIRST_DAY, typed.LAST_DAY]).toEqual([FIRST_DAY, LAST_DAY]);
  });

  it('email length (the @MaxLength on every email field)', () => {
    expect(rules.EMAIL_MAX_LENGTH).toBe(254);
  });
});

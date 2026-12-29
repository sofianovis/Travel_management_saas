import { HttpException, Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user.js';
import { ActivityService } from '../activity/activity.service.js';
import { dateOnly } from '../common/dates.js';
import { later, say, type Text } from '../common/i18n/language.js';
import { createValidationPipe } from '../common/validation/validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CustomersService, type DocumentHolder } from './customers.service.js';
import type { CheckedRowDto, ImportSource } from './dto/customer-import.dto.js';
import { CreateCustomerDto } from './dto/customer.dto.js';
import { maybeSamePerson } from './same-person.js';

/** What the agency already has about one line. */
export interface RowMatch {
  /** The customer who holds the line's passport or national number: the line cannot be saved. */
  holder: (DocumentHolder & { field: 'passport' | 'nin' }) | null;
  /** A customer who looks like the same person (often a renewed passport): staff decide. */
  similar: (DocumentHolder & { passport: string | null; dateOfBirth: Date | null }) | null;
}

/** What became of one line, in the order they were sent. */
export type RowResult =
  | { status: 'created'; customer: DocumentHolder }
  | { status: 'refused'; message: string; duplicate?: DocumentHolder & { field: string } };

const SOURCE_NAMES: Record<ImportSource, Text> = {
  passports: later('صور الجوازات', 'photos de passeports'),
  excel: later('ملف Excel', 'fichier Excel'),
};

const isoDay = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/**
 * Many customers at once (phase 2, piece 1, step C). The browser opens the ZIP
 * or the Excel file and shows its lines; staff check them; the lines then
 * arrive here with the same fields, and the same rules, as the customer form.
 */
@Injectable()
export class CustomerImportService {
  private readonly logger = new Logger(CustomerImportService.name);
  private readonly rules = createValidationPipe();

  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
    private readonly activity: ActivityService,
  ) {}

  /** For each line, the customer who already holds its numbers, or who looks like the same person. */
  async check(agencyId: string, rows: CheckedRowDto[]): Promise<RowMatch[]> {
    const values = (field: keyof CheckedRowDto) => rows.map((row) => row[field]).filter((value): value is string => Boolean(value));
    const known = await this.prisma.customer.findMany({
      where: {
        agencyId,
        OR: [
          { passport: { in: values('passport') } },
          { nin: { in: values('nin') } },
          { dateOfBirth: { in: values('dateOfBirth').map((day) => dateOnly(day)) } },
          { name: { in: values('name'), mode: 'insensitive' } },
          { nameLatin: { in: values('nameLatin'), mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, nameLatin: true, phone: true, dateOfBirth: true, passport: true, nin: true },
      orderBy: [{ joined: 'desc' }, { id: 'asc' }],
    });
    return rows.map((row) => {
      for (const field of ['passport', 'nin'] as const) {
        const holder = row[field] && known.find((customer) => customer[field] === row[field]);
        if (holder) return { holder: { field, id: holder.id, name: holder.name }, similar: null };
      }
      const similar = known.find((customer) => maybeSamePerson(row, { ...customer, dateOfBirth: isoDay(customer.dateOfBirth) }));
      return {
        holder: null,
        similar: similar ? { id: similar.id, name: similar.name, passport: similar.passport, dateOfBirth: similar.dateOfBirth } : null,
      };
    });
  }

  /**
   * Saves the lines one after another. A line that is refused (a wrong value, a
   * number another customer holds, also one saved just before) does not stop
   * the others. On an unexpected failure (the database is down...) the lines
   * left are not tried: they come back refused, ready to be sent again.
   */
  async import(user: AuthUser, source: ImportSource, rows: Record<string, unknown>[]): Promise<RowResult[]> {
    const results: RowResult[] = [];
    let stopped = false;
    for (const row of rows) {
      if (stopped) {
        results.push({ status: 'refused', message: this.notSaved() });
        continue;
      }
      try {
        const dto: CreateCustomerDto = await this.rules.transform(row, { type: 'body', metatype: CreateCustomerDto });
        const { id, name } = await this.customers.save(dto, user.agencyId, user.branchId);
        results.push({ status: 'created', customer: { id, name } });
      } catch (error) {
        if (error instanceof HttpException) {
          results.push(refusal(error));
        } else {
          this.logger.error(`Import stopped at line ${results.length + 1} of ${rows.length}: ${String(error)}`);
          stopped = true;
          results.push({ status: 'refused', message: this.notSaved() });
        }
      }
    }

    const created = results.filter((result) => result.status === 'created').length;
    if (created > 0) {
      const from = SOURCE_NAMES[source];
      this.activity.record(user, 'استيراد عملاء', () => say(`عدد العملاء المضافين من ${from()}: ${created}`, `Clients ajoutés depuis ${from()} : ${created}`));
    }
    return results;
  }

  private notSaved() {
    return say('لم يُحفظ هذا السطر. أعد المحاولة', 'Cette ligne n’a pas été enregistrée. Réessayez');
  }
}

/** The message of a refusal, and the customer it names when the number is already taken. */
function refusal(error: HttpException): RowResult {
  const body = error.getResponse();
  const { message, duplicate } = (typeof body === 'string' ? { message: body } : body) as {
    message?: string;
    duplicate?: DocumentHolder & { field: string };
  };
  return { status: 'refused', message: message ?? error.message, ...(duplicate ? { duplicate } : {}) };
}

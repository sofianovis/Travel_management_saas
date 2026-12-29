import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreateFinanceDto, UpdateFinanceDto } from './finance.dto.js';

const pipe = createValidationPipe();
const body = (metatype: ArgumentMetadata['metatype']): ArgumentMetadata => ({ type: 'body', metatype });
const validate = <T>(dto: new () => T, payload: unknown) => pipe.transform(payload, body(dto)) as Promise<T>;

async function fieldsOf(dto: new () => unknown, payload: unknown) {
  try {
    await validate(dto, payload);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    const errors = ((error as BadRequestException).getResponse() as { errors: { field: string; message: string }[] }).errors;
    for (const e of errors) expect(e.message).not.toMatch(/[a-z]{4,}/);
    return errors.map((e) => e.field).sort();
  }
  throw new Error('expected validation to fail');
}

/** What the finance page's handleSaveTransaction builds (blank optional fields become undefined). */
const pagePayload = {
  type: 'expense', category: 'operating_costs', amount: 12000, method: 'Cash',
  date: '2026-12-12', ref: undefined, notes: 'فواتير الإنترنت', status: 'confirmed',
  customerId: undefined, supplierName: 'Djezzy', branchId: undefined,
};

describe('CreateFinanceDto', () => {
  it('accepts the finance page payload', async () => {
    const dto = await validate(CreateFinanceDto, pagePayload);
    expect(dto).toMatchObject({ type: 'expense', amount: 12000, supplierName: 'Djezzy' });
  });

  it('strips id, agency, shift and timestamps', async () => {
    const dto = await validate(CreateFinanceDto, { ...pagePayload, id: 'TRX-1', agencyId: 'x', shiftId: 'y', createdAt: 'z', createdById: 'u' });
    for (const key of ['id', 'agencyId', 'shiftId', 'createdAt', 'createdById']) expect(dto).not.toHaveProperty(key);
  });

  it('requires type, category, a positive amount and a date', async () => {
    expect(await fieldsOf(CreateFinanceDto, {})).toEqual(['amount', 'category', 'date', 'type']);
    expect(await fieldsOf(CreateFinanceDto, { ...pagePayload, amount: 0 })).toEqual(['amount']);
    expect(await fieldsOf(CreateFinanceDto, { ...pagePayload, amount: -50 })).toEqual(['amount']);
  });

  it('refuses unknown values, and statuses that have their own request', async () => {
    expect(
      await fieldsOf(CreateFinanceDto, { ...pagePayload, type: 'دخل', category: 'أخرى', method: 'PayPal', status: 'voided' }),
    ).toEqual(['category', 'method', 'status', 'type']);
  });

  it('accepts a numeric string amount (form inputs)', async () => {
    const dto = await validate(CreateFinanceDto, { ...pagePayload, amount: '4500.75' });
    expect(dto.amount).toBe(4500.75);
  });
});

describe('UpdateFinanceDto', () => {
  it('corrects the description only: money, status and branch are dropped', async () => {
    const dto = await validate(UpdateFinanceDto, {
      notes: 'تصحيح', amount: 1, type: 'income', method: 'CIB', date: '2026-01-01', status: 'confirmed', branchId: '3f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c',
    });
    expect(dto).toEqual({ notes: 'تصحيح' });
  });
});

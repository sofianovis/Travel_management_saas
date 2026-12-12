import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreateBookingDto, UpdateBookingDto } from './booking.dto.js';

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

/** What NewBookingModal sends for a new flight booking. */
const modalPayload = {
  customerId: '', customerName: 'كريم بن صالح', phone: '0661 22 33 44',
  type: 'طيران', destination: 'إسطنبول', provider: 'Air Algérie',
  date: '2027-01-10', returnDate: '2027-01-20', pnr: 'X7Y8Z9',
  cost: 42000, amount: 55000, paidAmount: 55000, paymentStatus: 'مدفوع بالكامل', paymentMethod: 'نقداً',
  passengers: '', attachments: '', notes: '',
  id: 'B-12345', status: 'مؤكد',
};

describe('CreateBookingDto', () => {
  it('accepts the modal payload, ignores the client-chosen id, maps blanks to null', async () => {
    const dto = await validate(CreateBookingDto, modalPayload);
    expect(dto).not.toHaveProperty('id');
    expect(dto.customerId).toBeNull();
    expect(dto.passengers).toBeNull();
    expect(dto.amount).toBe(55000);
  });

  it('strips agency, shift and timestamps', async () => {
    const dto = await validate(CreateBookingDto, { ...modalPayload, agencyId: 'x', shiftId: 'y', createdAt: 'z' });
    expect(dto).not.toHaveProperty('agencyId');
    expect(dto).not.toHaveProperty('shiftId');
    expect(dto).not.toHaveProperty('createdAt');
  });

  it('requires a customer name and a known booking type', async () => {
    expect(await fieldsOf(CreateBookingDto, { ...modalPayload, customerName: ' ', type: undefined })).toEqual(['customerName', 'type']);
    expect(await fieldsOf(CreateBookingDto, { ...modalPayload, type: 'قطار' })).toEqual(['type']);
  });

  it('rejects negative or non-numeric amounts and unknown statuses', async () => {
    expect(
      await fieldsOf(CreateBookingDto, { ...modalPayload, amount: -5, cost: 'abc', status: 'done', paymentMethod: 'Bitcoin' }),
    ).toEqual(['amount', 'cost', 'paymentMethod', 'status']);
  });

  it('accepts numeric strings for amounts', async () => {
    const dto = await validate(CreateBookingDto, { ...modalPayload, amount: '1500.5', paidAmount: '' });
    expect(dto.amount).toBe(1500.5);
    expect(dto.paidAmount).toBeUndefined();
  });

  it('validates customer and branch ids as UUIDs', async () => {
    expect(await fieldsOf(CreateBookingDto, { ...modalPayload, customerId: 'C-1', branchId: 'main' })).toEqual(['branchId', 'customerId']);
  });
});

describe('UpdateBookingDto', () => {
  it('accepts the whole booking the page sends back on status change, keeping only editable fields', async () => {
    const stored = {
      ...modalPayload, id: 'B-12345', agencyId: 'a', branchId: '3f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c',
      shiftId: null, createdAt: '2026-12-12T10:00:00.000Z', destination: null, customerId: null,
    };
    const dto = await validate(UpdateBookingDto, { ...stored, status: 'ملغى' });
    expect(dto.status).toBe('ملغى');
    expect(dto).not.toHaveProperty('branchId');
    expect(dto).not.toHaveProperty('id');
  });

  it('allows a partial update', async () => {
    await expect(validate(UpdateBookingDto, { notes: 'تم الاتصال' })).resolves.toEqual({ notes: 'تم الاتصال' });
  });
});

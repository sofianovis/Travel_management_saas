import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { BookingPaymentDto, CancelBookingDto, CreateBookingDto, ListBookingsQueryDto, UpdateBookingDto } from './booking.dto.js';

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

/** A complete new flight booking, with fields the API must ignore. */
const modalPayload = {
  customerId: '', customerName: 'كريم بن صالح', phone: '0661 22 33 44',
  type: 'flight', destination: 'إسطنبول', provider: 'Air Algérie',
  date: '2027-01-10', returnDate: '2027-01-20', pnr: 'X7Y8Z9',
  cost: 42000, amount: 55000, paidAmount: 55000, paymentStatus: 'paid', paymentMethod: 'Cash',
  passengers: '', attachments: '', notes: '',
  id: 'B-12345', reference: 'B-2026-0001', status: 'confirmed',
};

describe('CreateBookingDto', () => {
  it('accepts the form, ignores a client-chosen id, number and payment status, maps blanks to null', async () => {
    const dto = await validate(CreateBookingDto, modalPayload);
    for (const ignored of ['id', 'reference', 'paymentStatus']) expect(dto).not.toHaveProperty(ignored);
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

  it('cannot create a cancelled booking', async () => {
    expect(await fieldsOf(CreateBookingDto, { ...modalPayload, status: 'cancelled' })).toEqual(['status']);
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
  it('keeps only editable fields when the whole booking is sent back: money and cancelling have their own requests', async () => {
    const stored = {
      ...modalPayload, agencyId: 'a', branchId: '3f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c',
      shiftId: null, createdAt: '2026-12-12T10:00:00.000Z', destination: null, customerId: null,
    };
    const dto = await validate(UpdateBookingDto, { ...stored, status: 'pending' });
    expect(dto.status).toBe('pending');
    for (const ignored of ['id', 'branchId', 'paidAmount', 'paymentMethod', 'paymentStatus']) expect(dto).not.toHaveProperty(ignored);
    expect(await fieldsOf(UpdateBookingDto, { status: 'cancelled' })).toEqual(['status']);
  });

  it('allows a partial update', async () => {
    await expect(validate(UpdateBookingDto, { notes: 'تم الاتصال' })).resolves.toEqual({ notes: 'تم الاتصال' });
  });
});

describe('BookingPaymentDto and CancelBookingDto', () => {
  it('a payment needs a direction, an amount above zero and a method', async () => {
    await expect(validate(BookingPaymentDto, { direction: 'refund', amount: '1500.5', method: 'CIB' })).resolves.toEqual({
      direction: 'refund', amount: 1500.5, method: 'CIB',
    });
    expect(await fieldsOf(BookingPaymentDto, { direction: 'in', amount: 0 })).toEqual(['amount', 'direction', 'method']);
  });

  it('a cancellation always states the refund, which may be 0', async () => {
    expect((await validate(CancelBookingDto, { refundAmount: 0 })).refundAmount).toBe(0);
    expect(await fieldsOf(CancelBookingDto, {})).toEqual(['refundAmount']);
    expect(await fieldsOf(CancelBookingDto, { refundAmount: -1 })).toEqual(['refundAmount']);
  });
});

describe('ListBookingsQueryDto', () => {
  it('treats blank filters as absent and fills in paging', async () => {
    const query = await validate(ListBookingsQueryDto, { search: ' ', type: '', status: '', period: '' });
    expect(query).toMatchObject({ page: 1, pageSize: 25 });
    for (const field of ['search', 'type', 'status', 'period'] as const) expect(query[field]).toBeUndefined();
  });
});

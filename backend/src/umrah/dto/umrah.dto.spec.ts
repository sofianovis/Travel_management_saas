import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { BookPackageDto, CancelBookingDto, CreatePackageDto, UpdatePilgrimDto } from './umrah.dto.js';

const pipe = createValidationPipe();
const validate = <T>(dto: new () => T, payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: dto } as ArgumentMetadata) as Promise<T>;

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

const A = '3f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c';
const B = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

/** What handleSavePackage sends (empty fields as "", prices parsed with `|| 0`). */
const packagePayload = {
  name: 'عمرة رمضان', status: 'مفتوح للتسجيل', flight: 'Air Algérie', departure: '2027-02-20', returnDate: '2027-03-06',
  departurePort: '', arrivalPort: '', departureTime: '', returnTime: '', guideName: '',
  makkahHotel: 'فندق مكة', madinahHotel: '', capacity: 45,
  prices: { quad: 195000, triple: 220000, double: 0 },
  costs: { flight: 90000, hotel: 0, visa: 25000 },
};

describe('CreatePackageDto', () => {
  it('accepts the Umrah page payload; empty text becomes null', async () => {
    const dto = await validate(CreatePackageDto, packagePayload);
    expect(dto).toMatchObject({ name: 'عمرة رمضان', capacity: 45, madinahHotel: null, prices: { quad: 195000 } });
  });

  it('requires a name and refuses bad values, including nested prices', async () => {
    expect(
      await fieldsOf(CreatePackageDto, {
        ...packagePayload, name: ' ', status: 'منتهي', capacity: 0, departure: '20/02/2027',
        prices: { quad: -1 },
      }),
    ).toEqual(['capacity', 'departure', 'name', 'prices.quad', 'status']);
  });

  it('strips agencyId and flat price columns sent by a client', async () => {
    const dto = await validate(CreatePackageDto, { name: 'x', agencyId: B, priceQuad: 1, id: A });
    expect(dto).toEqual({ name: 'x' });
  });
});

describe('BookPackageDto', () => {
  /** handleSavePilgrimBooking sends whole customer objects and its own prices. */
  const bookingPayload = {
    customerId: A,
    membersToBook: [
      { id: A, name: 'أحمد', tags: [], passportImageData: 'data:...' },
      { id: B, name: 'فاطمة', phone: '0555' },
    ],
    roomType: 'quad', isPaid: true, visaNumber: '', pricePerPerson: 1, amount: 2,
  };

  it('accepts the page payload and keeps only member ids; client prices are dropped', async () => {
    const dto = await validate(BookPackageDto, bookingPayload);
    expect(dto.membersToBook.map((m) => ({ ...m }))).toEqual([{ id: A }, { id: B }]);
    expect(dto).not.toHaveProperty('pricePerPerson');
    expect(dto).not.toHaveProperty('amount');
    expect(dto.visaNumber).toBeNull();
  });

  it('requires a customer, at least one valid member, a room type and the paid flag', async () => {
    expect(await fieldsOf(BookPackageDto, {})).toEqual(['customerId', 'isPaid', 'membersToBook', 'roomType']);
    expect(
      await fieldsOf(BookPackageDto, { ...bookingPayload, membersToBook: [{ id: 'C-001' }], roomType: 'suite' }),
    ).toEqual(['membersToBook.0.id', 'roomType']);
  });
});

describe('CancelBookingDto', () => {
  it('only takes the pilgrim id: the refund amount is decided by the server', async () => {
    const dto = await validate(CancelBookingDto, { pilgrimId: A, amountToRefund: 999999, pilgrimName: 'x', roomType: 'quad' });
    expect(dto).toEqual({ pilgrimId: A });
  });
});

describe('UpdatePilgrimDto', () => {
  it('accepts each manifest field the page edits', async () => {
    for (const [field, value] of [['visaNumber', 'V123'], ['visaStatus', 'في السفارة'], ['roomNumber', '412'], ['busNumber', '2']]) {
      await expect(validate(UpdatePilgrimDto, { [field]: value })).resolves.toEqual({ [field]: value });
    }
  });

  it('refuses an unknown visa status and never changes money or package', async () => {
    expect(await fieldsOf(UpdatePilgrimDto, { visaStatus: 'ok' })).toEqual(['visaStatus']);
    const dto = await validate(UpdatePilgrimDto, { pricePaid: 0, packageId: A, linkedCustomerId: B });
    expect(dto).toEqual({});
  });
});

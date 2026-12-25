import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreatePackageDto, CreateUmrahBookingDto, ListPackagesQueryDto, UmrahPaymentDto, UpdatePilgrimDto, WithdrawPilgrimsDto } from './umrah.dto.js';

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

/** What the package form sends (empty fields as ""). */
const packagePayload = {
  name: 'عمرة رمضان', status: 'open', airline: 'Air Algérie', departure: '2027-02-20', returnDate: '2027-03-06',
  departurePort: '', arrivalPort: '', departureTime: '', returnTime: '', guideName: '', guidePhone: '', guidePhoneSaudi: ' +966 50 123 4567 ',
  season: 1448, stays: [], capacity: 45, priceQuad: 195000, priceTriple: 220000.5, costFlight: 90000,
};

describe('CreatePackageDto', () => {
  it('accepts the form; empty text becomes null', async () => {
    expect(await validate(CreatePackageDto, packagePayload)).toMatchObject({
      name: 'عمرة رمضان', capacity: 45, guideName: null, guidePhone: null, guidePhoneSaudi: '+966 50 123 4567', priceTriple: 220000.5,
    });
    expect(await fieldsOf(CreatePackageDto, { name: 'x', guidePhone: 'مشرف', guidePhoneSaudi: '12' })).toEqual(['guidePhone', 'guidePhoneSaudi']);
  });

  it('reads the season; an empty one is left to be proposed', async () => {
    const seasonFrom = async (season: unknown) => (await validate(CreatePackageDto, { name: 'x', season })).season;
    expect([await seasonFrom('1448'), await seasonFrom(''), await seasonFrom(null)]).toEqual([1448, undefined, undefined]);
    for (const season of [2027, 1448.5, 'x']) expect(await fieldsOf(CreatePackageDto, { name: 'x', season })).toEqual(['season']);
    expect((await validate(ListPackagesQueryDto, { season: '1447' })).season).toBe(1447);
    expect(await fieldsOf(ListPackagesQueryDto, { season: 'all' })).toEqual(['season']);
  });

  it('reads hotel stays typed in the form', async () => {
    const { stays } = await validate(CreatePackageDto, {
      name: 'x',
      stays: [
        { id: A, city: 'makkah', hotel: ' فندق ', arrival: '2027-02-21', nights: '7', distance: '450', meals: 'breakfast', packageId: B },
        { id: '', city: 'other', otherCity: ' الطائف ', hotel: '', arrival: '', nights: '', distance: '', meals: '' },
      ],
    });
    expect(JSON.parse(JSON.stringify(stays))).toEqual([
      { id: A, city: 'makkah', hotel: 'فندق', arrival: '2027-02-21', nights: 7, distance: 450, meals: 'breakfast' },
      { city: 'other', otherCity: 'الطائف', hotel: null, arrival: null, nights: null, distance: null, meals: null },
    ]);
  });

  it('names each wrong field of a stay', async () => {
    const stays = [{ city: 'paris', arrival: 'x', nights: 0, distance: -1, meals: 'all' }, { city: 'other' }, { id: '12', city: 'jeddah', otherCity: 5 }];
    expect(await fieldsOf(CreatePackageDto, { name: 'x', stays })).toEqual([
      'stays.0.arrival', 'stays.0.city', 'stays.0.distance', 'stays.0.meals', 'stays.0.nights', 'stays.1.otherCity', 'stays.2.id',
    ]);
    expect(await fieldsOf(CreatePackageDto, { name: 'x', stays: Array(11).fill({ city: 'makkah' }) })).toEqual(['stays']);
    expect(await fieldsOf(CreatePackageDto, { name: 'x', stays: 'makkah' })).toEqual(['stays']);
  });

  it('reads the programme by day, each day once', async () => {
    const { days } = await validate(CreatePackageDto, { name: 'x', days: [{ day: '1', details: ' السفر ' }, { day: 2, details: 'زيارة' }] });
    expect(days).toEqual([{ day: 1, details: 'السفر' }, { day: 2, details: 'زيارة' }]);
    expect(await fieldsOf(CreatePackageDto, { name: 'x', days: [{ day: 1, details: 'أ' }, { day: 1, details: 'ب' }] })).toEqual(['days']);
    expect(await fieldsOf(CreatePackageDto, { name: 'x', days: [{ day: '', details: ' ' }, { day: 91, details: 'أ' }] })).toEqual([
      'days.0.day', 'days.0.details', 'days.1.day',
    ]);
    expect((await fieldsOf(CreatePackageDto, { name: 'x', days: [null] }))[0]).toMatch(/^days/);
  });

  it('cleans the included and not included lists', async () => {
    const dto = await validate(CreatePackageDto, { name: 'x', included: [' التأشيرة ', '', '  ', 'النقل'], excluded: null });
    expect(dto).toMatchObject({ included: ['التأشيرة', 'النقل'], excluded: [] });
    expect(await fieldsOf(CreatePackageDto, { name: 'x', included: 'التأشيرة', excluded: [5] })).toEqual(['excluded', 'included']);
    expect(await fieldsOf(CreatePackageDto, { name: 'x', included: Array(41).fill('أ'), excluded: ['أ'.repeat(201)] })).toEqual(['excluded', 'included']);
  });

  it('requires a name and refuses bad values, including the old Arabic statuses', async () => {
    expect(
      await fieldsOf(CreatePackageDto, { ...packagePayload, name: ' ', status: 'مفتوح للتسجيل', capacity: 0, departure: '20/02/2027', priceQuad: -1 }),
    ).toEqual(['capacity', 'departure', 'name', 'priceQuad', 'status']);
  });

  it('strips agencyId and id sent by a client', async () => {
    expect(await validate(CreatePackageDto, { name: 'x', agencyId: B, id: A })).toEqual({ name: 'x' });
  });
});

describe('CreateUmrahBookingDto', () => {
  const booking = { customerId: A, pilgrims: [{ customerId: A, roomType: 'quad' }, { customerId: B, roomType: 'double', price: 50000 }] };

  it('keeps only known fields, also inside each pilgrim', async () => {
    const dto = await validate(CreateUmrahBookingDto, { ...booking, total: 1, pilgrims: [{ ...booking.pilgrims[0], name: 'x', price: 5 }] });
    expect(JSON.parse(JSON.stringify(dto))).toEqual({ customerId: A, pilgrims: [{ customerId: A, roomType: 'quad', price: 5 }] });
  });

  it('requires a payer and at least one valid traveller, each once', async () => {
    expect(await fieldsOf(CreateUmrahBookingDto, {})).toEqual(['customerId', 'pilgrims']);
    expect(await fieldsOf(CreateUmrahBookingDto, { ...booking, pilgrims: [] })).toEqual(['pilgrims']);
    expect(await fieldsOf(CreateUmrahBookingDto, { ...booking, pilgrims: [booking.pilgrims[0], booking.pilgrims[0]] })).toEqual(['pilgrims']);
    expect(await fieldsOf(CreateUmrahBookingDto, { ...booking, pilgrims: [{ customerId: 'C-1', roomType: 'suite', price: -1 }] })).toEqual([
      'pilgrims.0.customerId', 'pilgrims.0.price', 'pilgrims.0.roomType',
    ]);
  });

  it('refuses a list that is not a list of pilgrims', async () => {
    expect(await fieldsOf(CreateUmrahBookingDto, { ...booking, pilgrims: 'x' })).toEqual(['pilgrims']);
    expect((await fieldsOf(CreateUmrahBookingDto, { ...booking, pilgrims: [null] }))[0]).toMatch(/^pilgrims/);
  });
});

describe('money on a booking', () => {
  it('a payment says which way, how much and how', async () => {
    expect(await fieldsOf(UmrahPaymentDto, { direction: 'gift', amount: 0 })).toEqual(['amount', 'direction', 'method']);
  });

  it('a withdrawal always states the refund', async () => {
    expect(await fieldsOf(WithdrawPilgrimsDto, { pilgrimIds: [A] })).toEqual(['refundAmount']);
    expect(await fieldsOf(WithdrawPilgrimsDto, { pilgrimIds: [A, A], refundAmount: 0 })).toEqual(['pilgrimIds']);
    await expect(validate(WithdrawPilgrimsDto, { pilgrimIds: [A], refundAmount: 0 })).resolves.toEqual({ pilgrimIds: [A], refundAmount: 0 });
  });
});

describe('UpdatePilgrimDto', () => {
  it('accepts each manifest field on its own', async () => {
    for (const [field, value] of [['busNumber', '2'], ['price', 5], ['kind', 'infant'], ['roomType', 'quint']]) {
      await expect(validate(UpdatePilgrimDto, { [field]: value })).resolves.toEqual({ [field]: value });
    }
  });

  it('refuses an unknown kind and never moves a pilgrim', async () => {
    expect(await fieldsOf(UpdatePilgrimDto, { roomType: 'tent', kind: 'baby' })).toEqual(['kind', 'roomType']);
    expect(await validate(UpdatePilgrimDto, { packageId: A, customerId: B, bookingId: A })).toEqual({});
  });
});

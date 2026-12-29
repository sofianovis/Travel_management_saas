import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreateAirlineDto, CreateAirportDto, CreateHotelDto } from './lookup.dto.js';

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

describe('lookup DTOs (payloads of the system-admin lookups page)', () => {
  it('hotel: drops `stars`, which has no column and made every creation fail', async () => {
    await expect(validate(CreateHotelDto, { name: ' فندق ', city: 'مكة', stars: 3 })).resolves.toEqual({
      name: 'فندق',
      city: 'مكة',
    });
  });

  it('airport: drops city/country and upper-cases the code', async () => {
    await expect(
      validate(CreateAirportDto, { name: 'مطار قرطاج', code: ' tun ', city: 'تونس', country: 'تونس' }),
    ).resolves.toEqual({ name: 'مطار قرطاج', code: 'TUN' });
  });

  it('airline: accepts IATA and ICAO codes', async () => {
    await expect(validate(CreateAirlineDto, { name: 'الجوية الجزائرية', code: 'ah' })).resolves.toEqual({
      name: 'الجوية الجزائرية',
      code: 'AH',
    });
    await expect(validate(CreateAirlineDto, { name: 'x', code: 'DAH' })).resolves.toBeTruthy();
  });

  it('requires names and refuses malformed codes', async () => {
    expect(await fieldsOf(CreateAirlineDto, { name: '', code: 'A' })).toEqual(['code', 'name']);
    expect(await fieldsOf(CreateAirportDto, { name: 'x', code: 'AL1' })).toEqual(['code']);
    expect(await fieldsOf(CreateHotelDto, {})).toEqual(['city', 'name']);
  });
});

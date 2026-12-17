import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreateCustomerDto, UpdateCustomerDto } from './customer.dto.js';

const pipe = createValidationPipe();
const body = (metatype: ArgumentMetadata['metatype']): ArgumentMetadata => ({ type: 'body', metatype });
const validate = <T>(dto: new () => T, payload: unknown) => pipe.transform(payload, body(dto)) as Promise<T>;

async function errorsOf(dto: new () => unknown, payload: unknown) {
  try {
    await validate(dto, payload);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return ((error as BadRequestException).getResponse() as { errors: { field: string; message: string }[] }).errors;
  }
  throw new Error('expected validation to fail');
}

/** Exactly what the customers page sends for a new customer with a blank form. */
const pagePayload = {
  firstName: 'محمد', lastName: 'بن علي', firstNameLatin: 'Mohamed', lastNameLatin: 'Benali',
  phone: '0555 12 34 56', whatsapp: '', email: '', type: 'Regular',
  gender: 'male', address: '', wilaya: 'وهران', bloodType: '',
  passport: '', passportIssue: '', passportExpiry: '',
  nationality: 'جزائري', dateOfBirth: '1980-05-17', placeOfBirth: '', nin: '',
  mahramName: '', mahramRelation: '', healthIssues: '', notes: '',
  tags: ['حج', 'VIP'], photoFileId: '', passportFileId: '',
  followUps: [{ id: '1734000000000', text: 'اتصل لتأكيد الموعد', date: '2026-12-12T10:00:00.000Z', isDone: false }],
  name: 'محمد بن علي', nameLatin: 'Mohamed Benali',
};

describe('CreateCustomerDto', () => {
  it('accepts the payload the customers page sends and maps blanks to null', async () => {
    const dto = await validate(CreateCustomerDto, pagePayload);
    expect(dto.name).toBe('محمد بن علي');
    expect(dto.phone).toBe('0555 12 34 56');
    expect(dto.whatsapp).toBeNull();
    expect(dto.email).toBeNull();
    expect(dto.bloodType).toBeNull();
    expect(dto.passportFileId).toBeNull();
    expect(dto.followUps).toHaveLength(1);
  });

  it('strips fields the client must not set', async () => {
    const dto = await validate(CreateCustomerDto, { ...pagePayload, agencyId: 'other', id: 'x', joined: '2000-01-01', branchId: 'b' });
    expect(dto).not.toHaveProperty('agencyId');
    expect(dto).not.toHaveProperty('id');
    expect(dto).not.toHaveProperty('joined');
    expect(dto).not.toHaveProperty('branchId');
  });

  it('requires a name', async () => {
    const errors = await errorsOf(CreateCustomerDto, { ...pagePayload, name: '  ' });
    expect(errors.map((e) => e.field)).toEqual(['name']);
  });

  it('rejects malformed contacts, dates and choices with Arabic messages', async () => {
    const errors = await errorsOf(CreateCustomerDto, {
      ...pagePayload,
      email: 'not-an-email',
      phone: 'abc',
      dateOfBirth: '17/05/1980',
      gender: 'other',
      bloodType: 'Z+',
      type: 'Gold',
    });
    expect(errors.map((e) => e.field).sort()).toEqual(['bloodType', 'dateOfBirth', 'email', 'gender', 'phone', 'type']);
    for (const e of errors) expect(e.message).not.toMatch(/[a-z]{4,}/);
  });

  it('takes photos and passports as uploaded file ids, never inline data', async () => {
    const id = '0b9f1c52-6d3e-4f7a-9a3c-2e1d4b5a6c7d';
    const dto = await validate(CreateCustomerDto, { ...pagePayload, photoFileId: id, personalPhotoData: 'data:image/jpeg;base64,/9j/4AAQ' });
    expect(dto.photoFileId).toBe(id);
    expect(dto).not.toHaveProperty('personalPhotoData');
    const errors = await errorsOf(CreateCustomerDto, { ...pagePayload, photoFileId: 'data:image/svg+xml;base64,PHN2Zz4=', passportFileId: '../x' });
    expect(errors.map((e) => e.field).sort()).toEqual(['passportFileId', 'photoFileId']);
  });

  it('validates each follow-up', async () => {
    const errors = await errorsOf(CreateCustomerDto, {
      ...pagePayload,
      followUps: [{ id: '1', text: '', date: 'yesterday', isDone: 'no' }],
    });
    expect(errors.map((e) => e.field).sort()).toEqual(['followUps.0.date', 'followUps.0.isDone', 'followUps.0.text']);
  });
});

describe('UpdateCustomerDto', () => {
  it('makes every field optional (partial update)', async () => {
    await expect(validate(UpdateCustomerDto, { notes: 'ملاحظة' })).resolves.toEqual({ notes: 'ملاحظة' });
  });

  it('keeps the type unchanged when blank instead of writing null to a required column', async () => {
    const dto = await validate(UpdateCustomerDto, { type: '' });
    expect(dto.type).toBeUndefined();
  });
});

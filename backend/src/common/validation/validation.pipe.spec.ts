import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from './validation.pipe.js';
import { LoginDto } from '../../auth/dto/login.dto.js';
import { RegisterDto } from '../../auth/dto/register.dto.js';
import { CreateUserDto, UpdateUserDto } from '../../settings/dto/user.dto.js';
import { UpdateSettingsDto } from '../../settings/dto/update-settings.dto.js';
import { CreateBranchDto } from '../../settings/dto/branch.dto.js';
import { CreateFinanceDto } from '../../finance/dto/finance.dto.js';
import { CreatePackageDto } from '../../umrah/dto/umrah.dto.js';

const pipe = createValidationPipe();
const body = (metatype: ArgumentMetadata['metatype']): ArgumentMetadata => ({ type: 'body', metatype });

async function validate<T>(dto: new () => T, payload: unknown): Promise<T> {
  return pipe.transform(payload, body(dto)) as Promise<T>;
}

async function errorsOf(dto: new () => unknown, payload: unknown): Promise<string[]> {
  try {
    await validate(dto, payload);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    const response = (error as BadRequestException).getResponse() as { errors: { field: string }[] };
    return response.errors.map((e) => e.field);
  }
  throw new Error('expected validation to fail');
}

const UUID = '3f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c';

describe('global validation pipe', () => {
  it('strips fields that are not declared on the DTO (mass assignment)', async () => {
    const dto = await validate(CreateBranchDto, { name: 'Oran', agencyId: 'other-agency', isMain: true, id: 'x' });
    expect(dto).toEqual({ name: 'Oran' });
  });

  it('returns one readable message plus per-field errors', async () => {
    try {
      await validate(LoginDto, { email: 'not-an-email', password: '' });
    } catch (error) {
      const response = (error as BadRequestException).getResponse() as { message: string; errors: unknown[] };
      expect(typeof response.message).toBe('string');
      expect(response.errors).toHaveLength(2);
      return;
    }
    throw new Error('expected validation to fail');
  });

  it('reports the first rule in reading order: a missing password is "required", not "too long"', async () => {
    try {
      await validate(LoginDto, { email: 'a@b.dz' });
    } catch (error) {
      const response = (error as BadRequestException).getResponse() as { message: string };
      expect(response.message).toBe('كلمة المرور مطلوبة');
      return;
    }
    throw new Error('expected validation to fail');
  });

  it('never leaks default English library messages for these DTOs', async () => {
    try {
      await validate(CreateUserDto, { name: 5, email: 5, password: 5, role: 5, branchId: 5 });
    } catch (error) {
      const response = (error as BadRequestException).getResponse() as { message: string };
      expect(response.message).not.toMatch(/[a-z]{4,}/);
      return;
    }
    throw new Error('expected validation to fail');
  });

  it('does not validate parameters typed as plain objects (unmigrated modules)', async () => {
    const payload = { anything: 'goes' };
    await expect(pipe.transform(payload, body(Object))).resolves.toBe(payload);
  });
});

describe('RegisterDto', () => {
  const valid = { agencyName: 'وكالة الأمل', subdomain: 'Al-Amal ', adminName: 'Karim', email: ' k@amal.dz ', password: 'longenough' };

  it('accepts a valid sign-up and normalizes subdomain and email', async () => {
    const dto = await validate(RegisterDto, valid);
    expect(dto.subdomain).toBe('al-amal');
    expect(dto.email).toBe('k@amal.dz');
  });

  it('rejects weak passwords, bad and reserved subdomains', async () => {
    expect(await errorsOf(RegisterDto, { ...valid, password: 'short' })).toEqual(['password']);
    expect(await errorsOf(RegisterDto, { ...valid, subdomain: 'a' })).toEqual(['subdomain']);
    expect(await errorsOf(RegisterDto, { ...valid, subdomain: 'admin' })).toEqual(['subdomain']);
    expect(await errorsOf(RegisterDto, { ...valid, subdomain: '-bad-' })).toEqual(['subdomain']);
  });
});

describe('CreateUserDto / UpdateUserDto (privilege escalation, finding S1)', () => {
  const valid = { name: 'Sara', email: 'sara@amal.dz', password: 'longenough', role: 'employee', branchId: UUID };

  it('accepts agency roles', async () => {
    for (const role of ['admin', 'branch_manager', 'employee']) {
      await expect(validate(CreateUserDto, { ...valid, role })).resolves.toMatchObject({ role });
    }
  });

  it('refuses to create or promote a superadmin', async () => {
    expect(await errorsOf(CreateUserDto, { ...valid, role: 'superadmin' })).toEqual(['role']);
    expect(await errorsOf(UpdateUserDto, { role: 'superadmin' })).toEqual(['role']);
  });

  it('never lets the client move a user to another agency or reactivate it', async () => {
    const dto = await validate(UpdateUserDto, { name: 'Sara', agencyId: 'other-agency', isActive: true });
    expect(dto).toEqual({ name: 'Sara' });
  });

  it('treats an empty password on edit as "keep current password"', async () => {
    const dto = await validate(UpdateUserDto, { name: 'Sara', password: '' });
    expect(dto.password).toBeUndefined();
  });

  it('rejects a short new password and a malformed branch id', async () => {
    expect(await errorsOf(UpdateUserDto, { password: 'short' })).toEqual(['password']);
    expect(await errorsOf(CreateUserDto, { ...valid, branchId: 'not-a-uuid' })).toEqual(['branchId']);
  });

  it('maps an empty branch to null', async () => {
    const dto = await validate(UpdateUserDto, { branchId: '' });
    expect(dto.branchId).toBeNull();
  });
});

describe('UpdateSettingsDto', () => {
  it('keeps only real AgencySettings columns', async () => {
    const dto = await validate(UpdateSettingsDto, {
      agencyName: 'وكالة الأمل',
      phone: '',
      currency: 'DZD',
      monthlyTarget: 2500000,
      bankName: 'BNA',
      taxRate: 19,
      isActive: true,
    });
    expect(dto).toEqual({ agencyName: 'وكالة الأمل', phone: null, currency: 'DZD', monthlyTarget: 2500000, bankName: 'BNA' });
  });

  it('stores the bank account number without the spaces typed between groups', async () => {
    expect((await validate(UpdateSettingsDto, { rib: ' 007 99999 0012345678-90 ' })).rib).toBe('00799999001234567890');
    expect((await validate(UpdateSettingsDto, { rib: '  ' })).rib).toBeNull();
    expect(await errorsOf(UpdateSettingsDto, { rib: '0079999900123456789' })).toEqual(['rib']);
  });

  it('accepts only full web addresses as links', async () => {
    expect((await validate(UpdateSettingsDto, { facebookUrl: 'https://facebook.com/agency' })).facebookUrl).toBe('https://facebook.com/agency');
    for (const facebookUrl of ['facebook.com/agency', 'javascript:alert(1)']) {
      expect(await errorsOf(UpdateSettingsDto, { facebookUrl })).toEqual(['facebookUrl']);
    }
  });

  it('ignores a NaN monthly target (sent as null) instead of failing the save', async () => {
    const dto = await validate(UpdateSettingsDto, { monthlyTarget: null });
    expect(dto.monthlyTarget).toBeUndefined();
  });

  it('takes the logo as an uploaded file id only, and refuses negative targets', async () => {
    expect(await errorsOf(UpdateSettingsDto, { logoFileId: 'data:image/svg+xml;base64,PHN2Zz4=' })).toEqual(['logoFileId']);
    // The former inline logo field is no longer accepted (stripped by the whitelist).
    expect(await validate(UpdateSettingsDto, { logoUrl: 'data:image/png;base64,AAAA' })).not.toHaveProperty('logoUrl');
    expect(await errorsOf(UpdateSettingsDto, { monthlyTarget: -1 })).toEqual(['monthlyTarget']);
  });
});

describe('step 8 column rules', () => {
  const entry = { type: 'income', category: 'other_income', amount: 1500.5, date: '2026-10-04' };

  it('money: at most two decimals (numeric(14,2) would round silently)', async () => {
    expect(await validate(CreateFinanceDto, { ...entry, amount: '1500.25' })).toMatchObject({ amount: 1500.25 });
    expect(await errorsOf(CreateFinanceDto, { ...entry, amount: 10.005 })).toEqual(['amount']);
    expect(await errorsOf(UpdateSettingsDto, { monthlyTarget: 0.001 })).toEqual(['monthlyTarget']);
  });

  it('dates: real calendar days only', async () => {
    expect(await validate(CreateFinanceDto, entry)).toMatchObject({ date: '2026-10-04' });
    expect(await errorsOf(CreateFinanceDto, { ...entry, date: '2026-02-31' })).toEqual(['date']);
    expect(await errorsOf(CreatePackageDto, { name: 'x', departure: '2026-13-01' })).toEqual(['departure']);
  });

  it('times: HH:MM as sent by <input type="time">, "" means none', async () => {
    expect(await validate(CreatePackageDto, { name: 'x', departureTime: '09:30', returnTime: '' })).toMatchObject({
      departureTime: '09:30',
      returnTime: null,
    });
    expect(await errorsOf(CreatePackageDto, { name: 'x', departureTime: '9h30' })).toEqual(['departureTime']);
  });
});

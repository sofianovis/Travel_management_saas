import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CloseShiftDto, OpenShiftDto } from './shift.dto.js';

const pipe = createValidationPipe();
const validate = <T>(dto: new () => T, payload: unknown) =>
  pipe.transform(payload, { type: 'body', metatype: dto } as ArgumentMetadata) as Promise<T>;

async function messagesOf(dto: new () => unknown, payload: unknown) {
  try {
    await validate(dto, payload);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return ((error as BadRequestException).getResponse() as { errors: { field: string; message: string }[] }).errors;
  }
  throw new Error('expected validation to fail');
}

describe('OpenShiftDto', () => {
  it('accepts the finance page payload, including a zero opening balance', async () => {
    await expect(validate(OpenShiftDto, { startingCash: 0 })).resolves.toEqual({ startingCash: 0 });
    await expect(validate(OpenShiftDto, { startingCash: '15000.5', branchId: undefined })).resolves.toMatchObject({
      startingCash: 15000.5,
    });
  });

  it('requires a non-negative amount (it used to default to 0 silently)', async () => {
    for (const payload of [{}, { startingCash: '' }, { startingCash: 'abc' }, { startingCash: -1 }]) {
      const errors = await messagesOf(OpenShiftDto, payload);
      expect(errors.map((e) => e.field)).toEqual(['startingCash']);
      expect(errors[0].message).not.toMatch(/[a-z]{4,}/);
    }
  });

  it('strips fields the client may not set', async () => {
    const dto = await validate(OpenShiftDto, { startingCash: 1, status: 'CLOSED', userId: 'x', expectedEndingCash: 9 });
    expect(dto).toEqual({ startingCash: 1 });
  });
});

describe('CloseShiftDto', () => {
  it('requires the counted amount', async () => {
    expect((await messagesOf(CloseShiftDto, {})).map((e) => e.field)).toEqual(['actualEndingCash']);
    await expect(validate(CloseShiftDto, { actualEndingCash: 0 })).resolves.toEqual({ actualEndingCash: 0 });
  });
});

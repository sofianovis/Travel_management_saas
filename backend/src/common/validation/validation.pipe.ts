import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

/** One invalid field in a 400 response. */
export interface FieldError {
  field: string;
  /** The single most relevant message for this field. */
  message: string;
}

/**
 * Flattens nested class-validator errors into `parent.child` paths, keeping
 * one message per field.
 *
 * class-validator runs a property's decorators bottom-up, so `constraints`
 * lists them in reverse reading order. Reversing it gives reading order, and
 * the first entry is the rule written first in the DTO. DTOs therefore put
 * the most basic rule on top (e.g. `@IsNotEmpty` before `@MinLength`), so a
 * missing password says "required", not "too long". Covered by tests.
 */
function flatten(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const messages = error.constraints ? Object.values(error.constraints).reverse() : [];
    const own = messages.length > 0 ? [{ field, message: messages[0] }] : [];
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

/**
 * Global validation for every request body, query and param that is typed
 * with a DTO class.
 *
 * - `whitelist`: properties without a validation decorator are stripped, so
 *   clients can no longer write arbitrary columns (mass assignment).
 *   Unknown fields are dropped rather than rejected for now, because the
 *   current frontend still sends extra fields; switch `forbidNonWhitelisted`
 *   on once the frontend sends exact payloads.
 * - `transform`: payloads become DTO instances, so `@Transform` (trim,
 *   empty-string-to-undefined) runs before validation.
 * - Messages are set on each decorator, in both languages (see `MSG` in rules.ts and common/i18n/language.ts).
 * - Parameters typed `any` are not validated; modules are migrated to DTOs
 *   one at a time.
 *
 * Errors keep Nest's shape (`statusCode`, `error`, `message`), with `message`
 * as one readable string that the frontend already shows, plus an `errors`
 * array with per-field details for forms.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: false,
    transform: true,
    exceptionFactory: (errors) => {
      const fieldErrors = flatten(errors);
      return new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: fieldErrors.map((e) => e.message).join(' · '),
        errors: fieldErrors,
      });
    },
  });
}

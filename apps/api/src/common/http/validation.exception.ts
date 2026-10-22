import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { FieldValidationError } from './api-response';

const rules: Record<string, string> = {
  whitelistValidation: 'Property is not allowed.',
  isString: 'Must be a string.',
  isInt: 'Must be an integer.',
  isEmail: 'Must be a valid email address.',
  isNotEmpty: 'Must not be empty.',
  minLength: 'Is shorter than the allowed length.',
  maxLength: 'Exceeds the allowed length.',
  arrayMaxSize: 'Exceeds the allowed number of items.',
  equals: 'Must match the required value.',
  isEnum: 'Must be an allowed value.',
  min: 'Is below the allowed minimum.',
  max: 'Exceeds the allowed maximum.',
  nestedValidation: 'Must be a valid nested object.',
};

export class RequestValidationException extends BadRequestException {
  constructor(readonly details: FieldValidationError[]) {
    super('Request validation failed');
  }
}

export function validationException(
  errors: ValidationError[],
): RequestValidationException {
  const details: FieldValidationError[] = [];
  function visit(items: ValidationError[], parent = '', depth = 0): void {
    if (depth > 10) return;
    for (const error of items) {
      if (details.length >= 50) return;
      const property = /^[A-Za-z0-9_]{1,64}$/.test(error.property ?? '')
        ? error.property
        : '[unknown]';
      const field = parent ? `${parent}.${property}` : property;
      const codes = [
        ...new Set(
          Object.keys(error.constraints ?? {}).map((code) =>
            rules[code] ? code : 'invalid',
          ),
        ),
      ];
      if (codes.length)
        details.push({
          field,
          codes,
          messages: codes.map((code) => rules[code] ?? 'Invalid value.'),
        });
      visit(error.children ?? [], field, depth + 1);
    }
  }
  visit(errors);
  return new RequestValidationException(details);
}

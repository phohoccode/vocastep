import { ConflictException } from '@nestjs/common';
import { RequestValidationException } from '../common/http/validation.exception';
import type { FieldValidationError } from '../common/http/api-response';

export const issue = (
  field: string,
  code: string,
  message: string,
): FieldValidationError => ({ field, codes: [code], messages: [message] });
export function invalid(field: string, code: string, message: string): never {
  throw new RequestValidationException([issue(field, code, message)]);
}
/** Trusted domain details only; arbitrary HttpException payloads remain redacted. */
export class ContentConflictException extends ConflictException {
  constructor(readonly details: FieldValidationError[]) {
    super();
  }
}
export function conflict(field: string, code: string, message: string): never {
  throw new ContentConflictException([issue(field, code, message)]);
}

import { SetMetadata } from '@nestjs/common';

export interface SuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface FieldValidationError {
  field: string;
  codes: string[];
  messages: string[];
}

export interface ErrorResponse {
  success: false;
  message: string;
  error: { code: string; details: FieldValidationError[] };
  requestId: string;
}

export const RESPONSE_MESSAGE = 'vocastep:response-message';
export const ResponseMessage = (message: string) =>
  SetMetadata(RESPONSE_MESSAGE, message);

/** Explicit opt-in for metadata; ordinary controller return values remain domain data. */
export class ResponsePayload<T> {
  constructor(
    readonly data: T,
    readonly meta: Record<string, unknown>,
  ) {}
}

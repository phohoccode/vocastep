import { Injectable } from '@nestjs/common';
import type {
  CallHandler,
  ExecutionContext,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import {
  RESPONSE_MESSAGE,
  ResponsePayload,
  type SuccessResponse,
} from './api-response';

@Injectable()
export class SuccessInterceptor implements NestInterceptor<
  unknown,
  SuccessResponse<unknown> | undefined
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<SuccessResponse<unknown> | undefined> {
    const response = context.switchToHttp().getResponse<Response>();
    const message =
      this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'Request completed successfully';
    return next.handle().pipe(
      map((value: unknown) => {
        if (response.statusCode === 204) return undefined;
        return {
          success: true,
          message,
          data:
            value instanceof ResponsePayload
              ? (value.data as unknown)
              : (value ?? null),
          ...(value instanceof ResponsePayload ? { meta: value.meta } : {}),
        };
      }),
    );
  }
}

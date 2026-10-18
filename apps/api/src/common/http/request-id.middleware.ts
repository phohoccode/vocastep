import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface CorrelatedRequest extends Request {
  requestId?: string;
}

export const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function createRequestId(inbound: unknown): string {
  return typeof inbound === 'string' &&
    inbound.trim() === inbound &&
    REQUEST_ID_PATTERN.test(inbound)
    ? inbound
    : randomUUID();
}

export function getRequestId(request: CorrelatedRequest): string {
  return (request.requestId ??= randomUUID());
}

export function requestIdMiddleware(
  request: CorrelatedRequest,
  response: Response,
  next: NextFunction,
): void {
  const inbound = request.headers['x-request-id'];
  request.requestId = createRequestId(inbound);
  response.setHeader('X-Request-ID', request.requestId);
  next();
}

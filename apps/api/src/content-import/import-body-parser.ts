import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { json, type RequestHandler } from 'express';

const parser = json({
  limit: 4 * 1024 * 1024,
  inflate: false,
  verify: (_request, _response, buffer) => {
    // Decode strictly before Express converts invalid bytes into replacement characters.
    new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  },
});
export const importBodyParser: RequestHandler = (request, response, next) => {
  if (request.method !== 'POST') return next();
  if (!request.is('application/json'))
    return next(new UnsupportedMediaTypeException());
  parser(request, response, (error: unknown) => {
    if (!error) return next();
    const status =
      typeof error === 'object' && error !== null && 'status' in error
        ? error.status
        : undefined;
    next(
      status === 413
        ? new PayloadTooLargeException()
        : status === 415
          ? new UnsupportedMediaTypeException()
          : new BadRequestException(),
    );
  });
};

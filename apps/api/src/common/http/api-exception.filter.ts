import { Catch, HttpException, Logger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import type { ErrorResponse } from './api-response';
import { getRequestId, type CorrelatedRequest } from './request-id.middleware';
import { RequestValidationException } from './validation.exception';
import { ContentConflictException } from '../../admin/content-errors';
import { MediaStorageException } from '../../media/media-error';
import { EnrichmentException } from '../../enrichment/enrichment.error';
import { MediaEnrichmentException } from '../../media-enrichment/media-enrichment.error';
import { BatchItemsFailedException } from '../../batches/batch.error';
import { LearningTopicNotReadyException } from '../../learning/learning-readiness.error';

const httpErrors: Record<number, readonly [string, string]> = {
  400: ['BAD_REQUEST', 'Bad request'],
  401: ['UNAUTHORIZED', 'Authentication is required'],
  403: ['FORBIDDEN', 'Access is forbidden'],
  404: ['NOT_FOUND', 'Resource not found'],
  405: ['METHOD_NOT_ALLOWED', 'Method not allowed'],
  409: ['CONFLICT', 'Request conflicts with the current resource state'],
  413: ['PAYLOAD_TOO_LARGE', 'Request payload is too large'],
  415: ['UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type'],
  422: ['UNPROCESSABLE_ENTITY', 'Request could not be processed'],
  429: ['TOO_MANY_REQUESTS', 'Too many requests'],
  503: ['SERVICE_UNAVAILABLE', 'Service is unavailable'],
};

// Express body-parser errors are not Nest HttpExceptions. Recognize only its
// specific size-limit error; arbitrary objects carrying a status still fail500.
const bodyLimitError = (error: unknown): boolean =>
  error instanceof Error &&
  error.name === 'PayloadTooLargeError' &&
  'type' in error &&
  error.type === 'entity.too.large' &&
  'status' in error &&
  error.status === 413;

@Catch()
export class ApiExceptionFilter implements ExceptionFilter<unknown> {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const requestId = getRequestId(http.getRequest<CorrelatedRequest>());
    const response = http.getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : bodyLimitError(exception)
          ? 413
          : 500;
    const statusCode = status >= 400 && status <= 599 ? status : 500;
    const validation = exception instanceof RequestValidationException;
    const [code, message] =
      exception instanceof MediaStorageException ||
      exception instanceof LearningTopicNotReadyException ||
      exception instanceof MediaEnrichmentException ||
      exception instanceof BatchItemsFailedException ||
      exception instanceof EnrichmentException
        ? [exception.code, exception.message]
        : validation
          ? ['VALIDATION_ERROR', 'Request validation failed']
          : (httpErrors[statusCode] ??
            (statusCode >= 500
              ? ['INTERNAL_SERVER_ERROR', 'An unexpected error occurred']
              : ['HTTP_ERROR', 'Request failed']));

    if (statusCode >= 500) {
      const stack = exception instanceof Error ? (exception.stack ?? '') : '';
      // Hash raw diagnostics; log only bounded class/call-site data, never error messages or requests.
      this.logger.error({
        event: 'api.request.failed',
        requestId,
        statusCode,
        exceptionType:
          exception instanceof Error &&
          /^[A-Za-z0-9_]{1,64}$/.test(exception.name)
            ? exception.name
            : 'UnknownError',
        fingerprint: createHash('sha256').update(stack).digest('hex'),
        locations: stack
          .split('\n')
          .slice(1)
          .filter((line) => /^\s+at /.test(line))
          .slice(0, 5)
          .map(
            (line) =>
              line.match(/([A-Za-z0-9_.-]+\.[cm]?[jt]s:\d+:\d+)\)?$/)?.[1],
          )
          .filter((location): location is string => Boolean(location)),
      });
    }

    const body: ErrorResponse = {
      success: false,
      message,
      error: {
        code,
        details:
          validation ||
          exception instanceof ContentConflictException ||
          exception instanceof LearningTopicNotReadyException
            ? exception.details
            : [],
      },
      requestId,
    };
    response.setHeader('X-Request-ID', requestId);
    response.status(statusCode).json(body);
  }
}

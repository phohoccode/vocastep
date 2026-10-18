import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  ErrorEnvelopeDto,
  HealthDataDto,
  SuccessEnvelopeDto,
} from '../common/http/api-schema.dto';
import { REQUEST_ID_PATTERN } from '../common/http/request-id.middleware';
import type { Environment } from './environment';

export const requestIdHeader = {
  description:
    'Safe inbound request ID or a generated UUID; matches error body requestId.',
  schema: { type: 'string', maxLength: 64, pattern: REQUEST_ID_PATTERN.source },
};

export function configureSwagger(
  app: INestApplication,
  config: Environment,
): void {
  if (!config.SWAGGER_ENABLED) return;
  const definition = new DocumentBuilder()
    .setTitle('VocaStep API')
    .setDescription(
      'VocaStep — A Vocabulary Learning Platform. Health is process liveness only; it does not verify MySQL connectivity.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'accessToken',
    )
    .addCookieAuth(
      'vocastep_refresh',
      { type: 'apiKey', in: 'cookie' },
      'refreshCookie',
    )
    .addGlobalParameters({
      name: 'X-Request-ID',
      in: 'header',
      required: false,
      ...requestIdHeader,
    })
    .addGlobalResponse(
      ...[400, 401, 403, 404, 409, 429, 500, 503].map((status) => ({
        status,
        description: 'Standard safe error envelope',
        type: ErrorEnvelopeDto,
        headers: { 'X-Request-ID': requestIdHeader },
      })),
    )
    .build();
  const document = SwaggerModule.createDocument(app, definition, {
    extraModels: [SuccessEnvelopeDto, ErrorEnvelopeDto, HealthDataDto],
  });
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
    raw: ['json'],
    customSiteTitle: 'VocaStep API documentation',
  });
}

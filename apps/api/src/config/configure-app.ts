import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import type { Environment } from './environment';
import { requestIdMiddleware } from '../common/http/request-id.middleware';
import { validationException } from '../common/http/validation.exception';

export function configureApp(app: INestApplication, config: Environment): void {
  app.setGlobalPrefix('api/v1');
  app.use(requestIdMiddleware);
  app.enableCors({
    origin: config.WEB_ORIGIN,
    credentials: true,
    exposedHeaders: ['X-Request-ID'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transform: true,
      validationError: { target: false, value: false },
      exceptionFactory: validationException,
    }),
  );
}

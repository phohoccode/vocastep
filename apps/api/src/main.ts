import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { configureApp } from './config/configure-app';
import type { Environment } from './config/environment';
import { configureSwagger } from './config/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Environment, true>);
  const environment: Environment = {
    NODE_ENV: config.get('NODE_ENV', { infer: true }),
    PORT: config.get('PORT', { infer: true }),
    WEB_ORIGIN: config.get('WEB_ORIGIN', { infer: true }),
    SWAGGER_ENABLED: config.get('SWAGGER_ENABLED', { infer: true }),
  };
  configureApp(app, environment);
  configureSwagger(app, environment);
  app.enableShutdownHooks();
  await app.listen(config.get('PORT', { infer: true }));
}
bootstrap().catch(() => {
  console.error(
    'API startup failed; check configuration and port availability.',
  );
  process.exitCode = 1;
});

import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { randomBytes } from 'node:crypto';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/config/configure-app';
import { configureSwagger } from '../../src/config/swagger';
import {
  validateEnvironment,
  type Environment,
} from '../../src/config/environment';
import { AuthRepository } from '../../src/auth/auth.repository';
import { PrismaService } from '../../src/prisma/prisma.service';
import type { MemoryAuthRepository } from './memory-auth.repository';

export function authEnvironment(
  overrides: Record<string, unknown> = {},
): Environment {
  return validateEnvironment({
    NODE_ENV: 'test',
    AUTH_ENABLED: 'true',
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
    AUTH_RATE_LIMIT: '1000',
    ...overrides,
  });
}

export async function authApp(
  config: Environment,
  repository?: MemoryAuthRepository,
  prisma?: PrismaService,
  overrides: Record<string, unknown> = {},
): Promise<INestApplication<App>> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ ...config, ...overrides }));
  if (repository) builder.overrideProvider(AuthRepository).useValue(repository);
  if (prisma) builder.overrideProvider(PrismaService).useValue(prisma);
  const module = await builder.compile();
  const app = module.createNestApplication<INestApplication<App>>();
  configureApp(app, config);
  configureSwagger(app, config);
  await app.init();
  return app;
}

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
import { DictionaryFetch } from '../../src/enrichment/dictionary-http';
import { enrichmentEnvironment } from '../../src/config/enrichment-settings';
import { StorageProvider } from '../../src/media/storage.provider';
import { MediaProviderTransport } from '../../src/media-enrichment/provider-http';
import { TEST_DICTIONARY_PROVIDER } from '../../src/enrichment/enrichment.types';
import { SyntheticProvider } from './synthetic.provider';

export function authEnvironment(
  overrides: Record<string, unknown> = {},
): Environment {
  return validateEnvironment({
    NODE_ENV: 'test',
    AUTH_ENABLED: 'true',
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
    AUTH_RATE_LIMIT: '1000',
    ENRICHMENT_ENABLED: 'false',
    ENRICHMENT_SYNTHETIC_ENABLED: 'false',
    VOCAB_DICTIONARY_LIVE_ENABLED: 'false',
    ...overrides,
  });
}

export async function authApp(
  config: Environment,
  repository?: MemoryAuthRepository,
  prisma?: PrismaService,
  overrides: Record<string, unknown> = {},
  dictionaryFetch?: DictionaryFetch,
  storage?: StorageProvider,
  mediaProvider?: MediaProviderTransport,
): Promise<INestApplication<App>> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        ...config,
        ...overrides,
        ...(Object.keys(overrides).some(
          (key) => key.startsWith('ENRICHMENT_') || key.startsWith('VOCAB_'),
        )
          ? { ENRICHMENT: enrichmentEnvironment(overrides) }
          : {}),
      }),
    );
  if (repository) builder.overrideProvider(AuthRepository).useValue(repository);
  if (overrides.ENRICHMENT_SYNTHETIC_ENABLED === 'true')
    builder
      .overrideProvider(TEST_DICTIONARY_PROVIDER)
      .useValue(new SyntheticProvider());
  if (prisma) builder.overrideProvider(PrismaService).useValue(prisma);
  if (dictionaryFetch)
    builder.overrideProvider(DictionaryFetch).useValue(dictionaryFetch);
  if (storage) builder.overrideProvider(StorageProvider).useValue(storage);
  if (mediaProvider)
    builder.overrideProvider(MediaProviderTransport).useValue(mediaProvider);
  const module = await builder.compile();
  const app = module.createNestApplication<INestApplication<App>>();
  configureApp(app, config);
  configureSwagger(app, config);
  await app.init();
  return app;
}

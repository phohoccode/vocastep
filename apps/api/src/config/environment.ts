import { authSettings, type AuthSettings } from './auth-settings';
import { mediaSettings, type MediaSettings } from './media-settings';
import {
  mediaEnrichmentSettings,
  type MediaEnrichmentSettings,
} from './media-enrichment-settings';
import {
  enrichmentEnvironment,
  type EnrichmentConfig,
} from './enrichment-settings';

export interface Environment {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  WEB_ORIGIN: string;
  SWAGGER_ENABLED: boolean;
  DATABASE_URL?: string;
  AUTH?: AuthSettings;
  MEDIA?: MediaSettings;
  MEDIA_ENRICHMENT?: MediaEnrichmentSettings;
  ENRICHMENT?: EnrichmentConfig;
}

export function validateEnvironment(
  input: Record<string, unknown>,
): Environment {
  const nodeEnv = input.NODE_ENV ?? 'development';
  if (
    nodeEnv !== 'development' &&
    nodeEnv !== 'test' &&
    nodeEnv !== 'production'
  ) {
    throw new Error('NODE_ENV must be development, test or production');
  }

  const rawPort = input.PORT ?? '3001';
  if (typeof rawPort !== 'string' || !/^\d+$/.test(rawPort)) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }

  const webOrigin =
    input.WEB_ORIGIN ??
    (nodeEnv === 'production' ? undefined : 'http://localhost:3000');
  if (typeof webOrigin !== 'string') {
    throw new Error('WEB_ORIGIN is required in production');
  }
  let url: URL;
  try {
    url = new URL(webOrigin);
  } catch {
    throw new Error('WEB_ORIGIN must be an HTTP(S) origin');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.origin !== webOrigin ||
    url.username ||
    url.password
  ) {
    throw new Error('WEB_ORIGIN must be an HTTP(S) origin without a path');
  }
  if (nodeEnv === 'production' && url.protocol !== 'https:') {
    throw new Error('WEB_ORIGIN must use HTTPS in production');
  }

  const toggle = input.SWAGGER_ENABLED;
  if (toggle !== undefined && toggle !== 'true' && toggle !== 'false') {
    throw new Error('SWAGGER_ENABLED must be true or false');
  }
  const databaseUrl = input.DATABASE_URL;
  if (databaseUrl !== undefined) {
    try {
      if (typeof databaseUrl !== 'string') throw new Error();
      const database = new URL(databaseUrl);
      if (
        database.protocol !== 'mysql:' ||
        !database.hostname ||
        database.pathname.length < 2 ||
        database.hash
      )
        throw new Error();
    } catch {
      throw new Error('DATABASE_URL must be a MySQL URL with a database name');
    }
  }
  const auth = authSettings(input);
  const media = mediaSettings(input);
  const enrichment = enrichmentEnvironment(input);
  const mediaEnrichment = mediaEnrichmentSettings(input);
  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    WEB_ORIGIN: webOrigin,
    SWAGGER_ENABLED:
      toggle === undefined ? nodeEnv !== 'production' : toggle === 'true',
    ...(typeof databaseUrl === 'string' ? { DATABASE_URL: databaseUrl } : {}),
    ...(auth ? { AUTH: auth } : {}),
    ...(media ? { MEDIA: media } : {}),
    ...(Object.keys(input).some((key) => key.startsWith('MEDIA_ENRICHMENT_'))
      ? { MEDIA_ENRICHMENT: mediaEnrichment }
      : {}),
    ...(Object.keys(input).some(
      (key) => key.startsWith('ENRICHMENT_') || key.startsWith('VOCAB_'),
    )
      ? { ENRICHMENT: enrichment }
      : {}),
  };
}

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadR2SmokeEnvironment } from '../src/media/r2-smoke-environment';
import { smokeSettings } from '../src/media/r2-smoke';
import { mediaSettings } from '../src/config/media-settings';
import { validateEnvironment } from '../src/config/environment';

// Metadata only: never print config, URLs, provider errors or connection strings.
try {
  const file = loadR2SmokeEnvironment({});
  const input = { ...file, ...process.env };
  const names = [
    'MEDIA_STORAGE_PROVIDER',
    'MEDIA_STORAGE_ENDPOINT',
    'MEDIA_STORAGE_REGION',
    'MEDIA_STORAGE_BUCKET',
    'MEDIA_STORAGE_ACCESS_KEY_ID',
    'MEDIA_STORAGE_SECRET_ACCESS_KEY',
    'MEDIA_PUBLIC_BASE_URL',
    'MEDIA_UPLOAD_TTL_SECONDS',
    'MEDIA_MAX_IMAGE_BYTES',
    'MEDIA_MAX_AUDIO_BYTES',
    'MEDIA_STORAGE_REAL_SMOKE',
    'MEDIA_STORAGE_SMOKE_PREFIX',
  ];
  let mediaValid = false;
  let smokeValid = false;
  let apiValid = false;
  const invalidFields: Record<string, string> = {};
  const invalid = (scope: string, error: unknown) => {
    const message = error instanceof Error ? error.message : '';
    const field = [
      ...names,
      'NODE_ENV',
      'PORT',
      'WEB_ORIGIN',
      'DATABASE_URL',
      'AUTH_ENABLED',
      'JWT_ACCESS_SECRET',
    ].find((name) => message.startsWith(name));
    invalidFields[scope] = field ?? 'CONFIGURATION_OR_EXPLICIT_SMOKE_GATE';
  };
  try {
    mediaValid = Boolean(mediaSettings(input));
  } catch (error) {
    invalid('media', error);
  }
  try {
    smokeSettings(input);
    smokeValid = true;
  } catch (error) {
    invalid('smoke', error);
  }
  try {
    validateEnvironment(input);
    apiValid = true;
  } catch (error) {
    invalid('api', error);
  }
  for (const name of names) {
    const value = input[name];
    console.log(
      JSON.stringify({
        name,
        source: Object.hasOwn(process.env, name)
          ? 'process'
          : Object.hasOwn(file, name)
            ? 'apps/api/.env'
            : 'unset',
        defined: value !== undefined,
        nonEmpty: typeof value === 'string' && value.length > 0,
        // Aggregate validation is explicit; do not pretend a disabled provider
        // validates unused credentials or that URL syntax proves gateway routing.
        validation:
          name === 'MEDIA_STORAGE_REAL_SMOKE' ||
          name === 'MEDIA_STORAGE_SMOKE_PREFIX'
            ? smokeValid
              ? 'smoke-contract-valid'
              : 'smoke-contract-not-validated'
            : mediaValid
              ? 'media-contract-valid'
              : 'media-contract-not-validated',
      }),
    );
  }
  let gatewayPathValid = false;
  let publicR2AliasConfigured = false;
  try {
    const url = new URL(String(input.MEDIA_PUBLIC_BASE_URL));
    gatewayPathValid = url.pathname
      .replace(/\/$/, '')
      .endsWith('/api/v1/media-assets');
    publicR2AliasConfigured = url.hostname.endsWith('.r2.dev');
  } catch {
    /* Optional or invalid URL. */
  }
  console.log(
    JSON.stringify({
      apiValid,
      mediaValid,
      smokeValid,
      gatewayPathValid,
      publicR2AliasConfigured,
      invalidFields,
      rootEnvExistsButNotLoaded: existsSync(
        resolve(__dirname, '../../../.env'),
      ),
      userConfiguredFileNames: Object.keys(file).filter((name) =>
        /MEDIA|R2|S3|CLOUDFLARE/.test(name),
      ),
      networkRequests: 0,
    }),
  );
  if (
    !apiValid ||
    !mediaValid ||
    !smokeValid ||
    !gatewayPathValid ||
    publicR2AliasConfigured
  )
    process.exitCode = 1;
} catch {
  console.error(
    'BLOCKED - private environment metadata unavailable; details suppressed.',
  );
  process.exitCode = 1;
}

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';

/** Explicitly authorized XAMPP mode; never silently fallback to an API URL. */
export function xamppDatabase(input: NodeJS.ProcessEnv): URL {
  const settings = parse(readFileSync(path.resolve(__dirname, '../../.env')));
  return validateXamppDatabase(input, settings.DATABASE_URL);
}

export function validateXamppDatabase(
  input: NodeJS.ProcessEnv,
  configuredUrl: string | undefined,
): URL {
  if (
    input.NODE_ENV === 'production' ||
    input.VOCASTEP_XAMPP_CONFIRMED !== 'vocastep_dev'
  ) {
    throw new Error(
      'XAMPP commands require explicit VOCASTEP_XAMPP_CONFIRMED=vocastep_dev and non-production mode.',
    );
  }
  let url: URL;
  try {
    if (!configuredUrl) throw new Error();
    url = new URL(configuredUrl);
  } catch {
    throw new Error(
      'Existing API env must contain a parseable local DATABASE_URL.',
    );
  }
  if (
    url.protocol !== 'mysql:' ||
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    (url.port && url.port !== '3306') ||
    url.pathname !== '/vocastep_dev' ||
    url.hash ||
    url.search
  ) {
    throw new Error(
      'XAMPP mode requires the existing URL to target loopback:3306/vocastep_dev without connection overrides.',
    );
  }
  // Existing developer-provided credential fields are preserved, even if the local
  // account is privileged/has no password. We never guess or create credentials.
  return url;
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { SmokeConfigurationError } from './r2-smoke';

/** Match the API workspace's .env, independently of the invoking directory.
 * Do not mutate process.env; an explicit process value (even empty) wins. */
export function loadR2SmokeEnvironment(
  input: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  let file: Record<string, string> = {};
  try {
    file = parse(readFileSync(resolve(__dirname, '../../.env')));
  } catch (error) {
    if (
      !error ||
      typeof error !== 'object' ||
      !('code' in error) ||
      error.code !== 'ENOENT'
    )
      throw new SmokeConfigurationError();
  }
  return { ...file, ...input };
}

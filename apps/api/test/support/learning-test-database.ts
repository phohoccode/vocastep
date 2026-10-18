import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import type { PrismaService } from '../../src/prisma/prisma.service';

export const learningTestDefault = 'vocastep_learning_engine_test';

export class LearningTestSafetyError extends Error {}

export function learningTestName(input: NodeJS.ProcessEnv): string {
  const name = input.VOCASTEP_LEARNING_TEST_DATABASE ?? learningTestDefault;
  if (
    input.NODE_ENV === 'production' ||
    !/^vocastep_learning_engine_test(?:_[a-f0-9]{12})?$/.test(name) ||
    input.VOCASTEP_LEARNING_TEST_CONFIRMED !== name
  )
    throw new LearningTestSafetyError(
      'Learning test requires its exact isolated name confirmation and non-production mode.',
    );
  return name;
}

/** Reuse private local credentials, changing only the schema in memory. */
export function validateLearningTestDatabase(
  input: NodeJS.ProcessEnv,
  configuredUrl: string | undefined,
): URL {
  const name = learningTestName(input);
  let url: URL;
  try {
    if (!configuredUrl) throw new Error();
    url = new URL(configuredUrl);
  } catch {
    throw new LearningTestSafetyError(
      'Learning test requires the existing local API database configuration.',
    );
  }
  if (
    url.protocol !== 'mysql:' ||
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    (url.port && url.port !== '3306') ||
    url.pathname !== '/vocastep_dev' ||
    url.search ||
    url.hash
  )
    throw new LearningTestSafetyError(
      'Learning test credentials must originate from loopback:3306/vocastep_dev without URL overrides.',
    );
  url.pathname = '/' + name;
  return url;
}

export function learningTestDatabase(input: NodeJS.ProcessEnv): URL {
  // Check confirmation before accessing private configuration.
  learningTestName(input);
  let configured: string | undefined;
  try {
    configured = parse(
      readFileSync(path.resolve(__dirname, '../../.env')),
    ).DATABASE_URL;
  } catch {
    throw new LearningTestSafetyError(
      'Cannot read the existing private local API configuration.',
    );
  }
  return validateLearningTestDatabase(input, configured);
}

export interface LearningServerIdentity {
  version: string;
  databaseName: string | null;
  port: number | bigint;
}

export function assertLearningServer(
  identity: LearningServerIdentity,
  expectedDatabase: string | null,
): void {
  if (
    identity.version !== '10.4.32-MariaDB' ||
    Number(identity.port) !== 3306 ||
    identity.databaseName !== expectedDatabase
  )
    throw new LearningTestSafetyError(
      'Learning test server/database identity mismatch; operation refused.',
    );
}

export async function assertLearningTarget(
  service: PrismaService,
): Promise<void> {
  // Resolve/validate the host, port and name again, never the configured default DB.
  const url = learningTestDatabase(process.env);
  const rows = await service.client.$queryRaw<LearningServerIdentity[]>`
    SELECT VERSION() AS version, DATABASE() AS databaseName, @@port AS port`;
  if (rows.length !== 1)
    throw new LearningTestSafetyError('Learning test identity unavailable.');
  assertLearningServer(rows[0], url.pathname.slice(1));
}

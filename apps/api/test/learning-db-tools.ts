import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { testDatabaseService } from './support/database-client';
import { inspectDatabase } from './support/database-schema';
import { databaseFailure } from './support/local-database';
import { prismaPreflightTarget } from '../src/config/prisma-command-policy';
import {
  learningTestDatabase,
  assertLearningServer,
  assertLearningTarget,
  type LearningServerIdentity,
  LearningTestSafetyError,
} from './support/learning-test-database';

async function main(): Promise<void> {
  const mode = process.argv[2];
  if (!['create', 'migrate', 'status', 'test'].includes(mode))
    throw new LearningTestSafetyError('Expected isolated learning DB command.');
  const mediaOnly = process.argv[3] === '--media-only';
  const reportsOnly = process.argv[3] === '--reports-only';
  if (
    process.argv.length >
    ((mediaOnly || reportsOnly) && mode === 'test' ? 4 : 3)
  )
    throw new LearningTestSafetyError(
      'Unexpected isolated database command option.',
    );
  const target = learningTestDatabase(process.env);
  const name = target.pathname.slice(1);
  process.env.VOCASTEP_DB_MODE = 'learning-test';

  if (mode === 'create') {
    // No default database: even CREATE cannot accidentally select vocastep_dev.
    const adapter = await new PrismaMariaDb({
      host: target.hostname,
      port: 3306,
      user: decodeURIComponent(target.username),
      password: decodeURIComponent(target.password),
      connectionLimit: 1,
      connectTimeout: 2000,
      acquireTimeout: 3000,
      timezone: 'Z',
    }).connect();
    try {
      const connection = await adapter.underlyingDriver().getConnection();
      try {
        const rows = await connection.query<LearningServerIdentity[]>(
          'SELECT VERSION() AS version, DATABASE() AS databaseName, @@port AS port',
        );
        assertLearningServer(rows[0], null);
        const existing = await connection.query<{ name: string }[]>(
          'SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
          [name],
        );
        if (existing.length) {
          const tables = await connection.query<{ name: string }[]>(
            'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
            [name],
          );
          throw new LearningTestSafetyError(
            tables.length
              ? 'Existing target has tables; create refused. Choose a unique isolated suffix; never reset it.'
              : 'Existing target is empty but ownership is unproven; choose a unique isolated suffix.',
          );
        } else {
          // Name has a strict identifier allowlist, never interpolated credentials.
          await connection.query(
            `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
          );
        }
      } finally {
        await connection.release();
      }
    } finally {
      await adapter.dispose();
    }
  }

  const service = testDatabaseService();
  try {
    await assertLearningTarget(service);
    await inspectDatabase(
      service,
      mode === 'create' || mode === 'migrate' ? 'migrate' : 'test',
      false,
    );
    console.log(
      `Verified isolated target ${target.hostname}:3306/${name}; MariaDB 10.4.32.`,
    );
    if (mode === 'create') {
      console.log(
        'PASS: isolated database exists, has no application records, and identity is verified.',
      );
      return;
    }
    if (mode === 'test') {
      await service.onModuleDestroy();
      const result = spawnSync(
        process.execPath,
        [
          '--require',
          require.resolve('ts-node/register'),
          mediaOnly
            ? 'test/media.db-spec.ts'
            : reportsOnly
              ? 'test/reports.db-spec.ts'
              : 'test/run-db.ts',
        ],
        {
          stdio: 'inherit',
          env: { ...process.env, TS_NODE_PROJECT: 'tsconfig.db.json' },
        },
      );
      // Also prove exact-fixture cleanup: all application tables must be empty.
      await assertLearningTarget(service);
      await inspectDatabase(service, 'test', false);
      if (result.status !== 0)
        throw new LearningTestSafetyError(
          'Isolated database tests failed; sanitized assertions appear above.',
        );
      console.log(
        'PASS: all fixture rows removed; migration checksums/history intact.',
      );
      return;
    }
    await assertLearningTarget(service);
    const cli = path.join(
      path.dirname(require.resolve('prisma/package.json')),
      'build/index.js',
    );
    const result = spawnSync(
      process.execPath,
      [cli, 'migrate', mode === 'migrate' ? 'deploy' : 'status'],
      {
        env: {
          ...process.env,
          DATABASE_URL: target.toString(),
          VOCASTEP_PRISMA_PREFLIGHT: prismaPreflightTarget(target),
        },
        encoding: 'utf8',
        timeout: 60000,
        maxBuffer: 1024 * 1024,
      },
    );
    // CLI output may contain private datasource fields; never forward it.
    if (result.status !== 0)
      throw new LearningTestSafetyError(
        'Isolated Prisma migration command failed; private CLI output suppressed.',
      );
    await assertLearningTarget(service);
    await inspectDatabase(service, 'test', false);
    console.log(
      `PASS: isolated migration ${mode}; all thirteen migration checksums complete, application tables empty.`,
    );
  } finally {
    await service.onModuleDestroy();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof LearningTestSafetyError
      ? error.message
      : databaseFailure(error, 'isolated learning workflow').message,
  );
  process.exitCode = 1;
});

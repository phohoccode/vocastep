import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { testDatabaseService } from './support/database-client';
import { localTestDatabase, databaseFailure } from './support/local-database';
import { xamppDatabase } from './support/xampp-database';
import { inspectDatabase } from './support/database-schema';
import { prismaPreflightTarget } from '../src/config/prisma-command-policy';

async function main(): Promise<void> {
  // Check before spawning the test runner or creating a connection.
  const xampp = process.argv.includes('--xampp');
  if (xampp) process.env.VOCASTEP_DB_MODE = 'xampp';
  else delete process.env.VOCASTEP_DB_MODE;
  const target = xampp
    ? xamppDatabase(process.env)
    : localTestDatabase(process.env);
  const mode = process.argv[2];
  if (!['migrate', 'status', 'test'].includes(mode)) {
    throw new Error('Expected a DB command: migrate, status or test.');
  }
  if (mode === 'test') {
    // Refuse to insert fixtures into a populated or unrelated local schema.
    const service = testDatabaseService();
    try {
      await inspectDatabase(service, 'test', xampp);
    } catch (error) {
      throw databaseFailure(error);
    } finally {
      await service.onModuleDestroy().catch(() => {
        throw new Error(
          'Local DB disconnect failed; driver details suppressed.',
        );
      });
    }
    const result = spawnSync(
      process.execPath,
      ['--require', require.resolve('ts-node/register'), 'test/run-db.ts'],
      { stdio: 'inherit' },
    );
    if (result.status !== 0) process.exitCode = 1;
    return;
  }

  const service = testDatabaseService();
  try {
    // At most 10 attempts with bounded adapter timeouts; no endless readiness loop.
    let ready = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        await service.client.$queryRaw`SELECT 1`;
        ready = true;
        break;
      } catch {
        if (attempt < 9) await setTimeout(1000);
      }
    }
    if (!ready) throw new Error('not ready');

    if (mode === 'migrate') {
      await inspectDatabase(service, 'migrate', xampp);
    }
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
    // Prisma output can contain datasource details. Never forward it or the raw error.
    if (result.status !== 0)
      throw new Error('Prisma migration command failed.');
    console.log(`PASS: local database migration ${mode}; SELECT 1 succeeded.`);
  } catch (error) {
    throw databaseFailure(error);
  } finally {
    await service.onModuleDestroy().catch(() => {
      throw new Error('Local DB disconnect failed; driver details suppressed.');
    });
  }
}

void main().catch((error: unknown) => {
  // Only our safe, fixed messages may reach the terminal.
  console.error(
    error instanceof Error ? error.message : 'Local DB check failed.',
  );
  process.exitCode = 1;
});

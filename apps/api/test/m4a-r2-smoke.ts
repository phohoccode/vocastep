import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { loadR2SmokeEnvironment } from '../src/media/r2-smoke-environment';
import { smokeSettings } from '../src/media/r2-smoke';
import { LocalE2eStorage } from './support/local-e2e-storage';
import { verifyM4aLifecycle } from './support/m4a-lifecycle';
import { verifiedTestDatabaseService } from './support/database-client';
import { inspectDatabase } from './support/database-schema';

/** Opt-in test only: never imported by the app or default DB runner. No transcoding. */
async function main() {
  const live = smokeSettings(loadR2SmokeEnvironment());
  process.env.NODE_ENV = 'test';
  process.env.MEDIA_STORAGE_PROVIDER = 'disabled';
  process.env.MEDIA_ENRICHMENT_ENABLED = 'false';
  process.env.VOCASTEP_DB_MODE = 'learning-test';
  const db = await verifiedTestDatabaseService();
  try {
    await inspectDatabase(db, 'test', false);
  } finally {
    await db.onModuleDestroy();
  }
  const { adminFixture } = createRequire(__filename)(
    './support/admin-fixture',
  ) as typeof import('./support/admin-fixture');
  const dir = await mkdtemp(join(tmpdir(), 'vocastep-07p-r2-')),
    ledger = join(dir, 'exact-object-ledger.jsonl');
  await writeFile(ledger, '', { mode: 0o600 });
  const run =
    new Date().toISOString().slice(0, 10).replace(/-/g, '') +
    '-' +
    randomBytes(6).toString('hex');
  const storage = new LocalE2eStorage(live.storage, live.prefix, run, ledger);
  let cleaned = false;
  const cleanup = async () => {
    const events = (await readFile(ledger, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { applicationKey: string });
    for (const key of new Set(events.map((event) => event.applicationKey))) {
      await storage.remove(key);
      assert.equal(await storage.inspect(key), null);
    }
    cleaned = true;
  };
  try {
    await adminFixture(
      async (f) => {
        try {
          await verifyM4aLifecycle(f, storage, {
            put: async (ticket, key, bytes) => {
              assert.equal(ticket.headers['Content-Type'], 'audio/mp4');
              const mismatch = await fetch(ticket.url, {
                method: 'PUT',
                body: new Uint8Array(bytes),
                headers: { ...ticket.headers, 'Content-Type': 'audio/x-m4a' },
                redirect: 'error',
                signal: AbortSignal.timeout(15000),
              });
              assert.equal(mismatch.status, 403);
              await mismatch.body?.cancel();
              assert.equal(await storage.inspect(key), null);
              const result = await fetch(ticket.url, {
                method: 'PUT',
                body: new Uint8Array(bytes),
                headers: ticket.headers,
                redirect: 'error',
                signal: AbortSignal.timeout(15000),
              });
              assert(result.ok);
              await result.body?.cancel();
            },
            preview: async (url, _key, bytes) => {
              const result = await fetch(url, {
                redirect: 'error',
                signal: AbortSignal.timeout(15000),
              });
              assert.equal(result.status, 200);
              assert.equal(result.headers.get('content-type'), 'audio/mp4');
              assert.equal(
                Number(result.headers.get('content-length')),
                bytes.length,
              );
              assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
            },
          });
        } finally {
          await cleanup();
        }
      },
      false,
      {},
      undefined,
      {
        settings: {
          ...live.storage,
          publicBaseUrl: 'https://api.example.invalid/api/v1/media-assets',
        },
        storage,
      },
    );
    const postflight = await verifiedTestDatabaseService();
    try {
      await inspectDatabase(postflight, 'test', false);
    } finally {
      await postflight.onModuleDestroy();
    }
    console.log(
      'PASS R2_REAL + DB_REAL_LOCAL + HTTP_INTEGRATION: M4A canonical/alias, mismatched signed PUT Content-Type denied403/no object, valid PUT, metadata, DRAFT/finalize/replay, private GET bytes, manual review, Entry audio link and public gateway bytes. Browser playback/CORS NOT_RUN.',
    );
    console.log(
      'PASS: exact test objects deleted/HEAD404; isolated schema empty with migration checksums intact.',
    );
  } finally {
    storage.onModuleDestroy();
    if (cleaned) {
      await unlink(ledger);
      await rmdir(dir);
    }
  }
}
void main().catch(() => {
  console.error(
    'BLOCKED_R2_REAL/FAIL: opt-in, isolated database or M4A lifecycle verification failed; private details suppressed. Exact-object ledger retained if cleanup was incomplete.',
  );
  process.exitCode = 1;
});

import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import request from 'supertest';
import { loadR2SmokeEnvironment } from '../src/media/r2-smoke-environment';
import { smokeSettings } from '../src/media/r2-smoke';
import { LocalE2eStorage } from './support/local-e2e-storage';
import {
  FakeMediaProvider,
  fakeMediaConfiguration,
  pngBytes,
  mp3Bytes,
} from './support/fake-media-provider';
import type { MediaAsset } from '../src/generated/prisma/client';

/** Explicit opt-in only. Never imported by run-db or registered in AppModule.
 * Real Nest/Prisma/R2; only provider HTTPS responses are synthetic.
 * Every object is mapped inside the existing authorized smoke prefix/run. */
async function main() {
  const live = smokeSettings(loadR2SmokeEnvironment()); // honor existing process opt-out/production gate
  process.env.NODE_ENV = 'test';
  process.env.MEDIA_STORAGE_PROVIDER = 'disabled'; // default AppModule cannot use unscoped storage
  process.env.VOCASTEP_DB_MODE = 'learning-test';
  // Delay AppModule loading until the isolated process defaults above are applied.
  const localModule: unknown = createRequire(__filename)(
    './support/admin-fixture',
  );
  const { adminFixture } =
    localModule as typeof import('./support/admin-fixture');
  const dir = await mkdtemp(join(tmpdir(), 'vocastep-stage5-r2-'));
  const ledger = join(dir, 'exact-object-ledger.jsonl');
  await writeFile(ledger, '', { mode: 0o600 });
  const run =
    new Date().toISOString().slice(0, 10).replace(/-/g, '') +
    '-' +
    randomBytes(6).toString('hex');
  const storage = new LocalE2eStorage(live.storage, live.prefix, run, ledger);
  const fake = await fakeMediaConfiguration(),
    transport = new FakeMediaProvider();
  let cleaned = false;
  const cleanupObjects = async () => {
    const events = (await readFile(ledger, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { applicationKey: string });
    const keys = new Set(events.map((e) => e.applicationKey));
    for (const key of keys) {
      await storage.remove(key);
      assert.equal(await storage.inspect(key), null);
    }
    cleaned = true;
  };
  try {
    await adminFixture(
      async (f) => {
        try {
          const data = <T>(r: { body: unknown }) =>
            (r.body as { data: T }).data;
          const post = (path: string, input: object, key = randomUUID()) =>
            request(f.app.getHttpServer())
              .post('/api/v1/admin/media-enrichment/' + path)
              .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
              .set('Origin', 'http://localhost:3000')
              .set('Idempotency-Key', key)
              .send(input);
          const verifyPreview = async (asset: MediaAsset, bytes: Buffer) => {
            assert.equal(asset.status, 'DRAFT');
            assert.equal(asset.publicUrl, null);
            assert.equal(asset.byteSize, bytes.length);
            assert.equal(
              asset.sha256,
              createHash('sha256').update(bytes).digest('hex'),
            );
            assert.equal(
              (await f.call('get', `media-assets/${asset.id}`)).status,
              404,
            );
            const response = await f.call(
              'get',
              `admin/media-uploads/${asset.id}/preview`,
            );
            assert.equal(response.status, 200);
            const url = data<{ url: string }>(response).url;
            const signed = await fetch(url, {
              redirect: 'error',
              signal: AbortSignal.timeout(10000),
            });
            assert.equal(signed.status, 200);
            assert.equal(
              Number(signed.headers.get('content-length')),
              bytes.length,
            );
            assert.deepEqual(Buffer.from(await signed.arrayBuffer()), bytes);
          };
          const entry = await f.createEntry('storage smoke'),
            sense = await f.createSense(entry.id);
          const image = await post('images/import', {
            senseId: sense.id,
            candidateId: '333',
            provider: 'WIKIMEDIA',
            confirmRights: true,
            verificationEvidence:
              'Synthetic provider fixture; test-only source/rights attestation, no real licensed image claim.',
            altText: 'Synthetic storage fixture',
          });
          assert.equal(image.status, 200);
          await verifyPreview(
            data<{ media: MediaAsset }>(image).media,
            pngBytes,
          );
          const key = randomUUID(),
            input = {
              entryId: entry.id,
              locale: 'en-US',
              voice: 'en-US-Standard-A',
              speakingRate: 1,
              format: 'MP3',
              confirmRights: true,
            };
          const audio = await post('tts/generate', input, key);
          assert.equal(audio.status, 200);
          await verifyPreview(
            data<{ media: MediaAsset }>(audio).media,
            mp3Bytes,
          );
          assert.equal((await post('tts/generate', input, key)).status, 200);
          assert.equal(transport.syntheses, 1);
          // Existing browser contract, exercised through real Node PUT (not browser/CORS).
          const intent = await f.call('post', 'admin/media-uploads/intents', {
            requestId: randomUUID(),
            type: 'IMAGE',
            filename: 'fixture.png',
            mimeType: 'image/png',
            byteSize: pngBytes.length,
            sha256: createHash('sha256').update(pngBytes).digest('hex'),
            source: 'Synthetic smoke fixture',
            attribution: 'Synthetic test author',
            license: 'Test-only fixture',
            altText: 'Synthetic pixel header',
          });
          assert.equal(intent.status, 201);
          const ticket = data<{
            id: string;
            url: string;
            headers: Record<string, string>;
          }>(intent);
          const put = await fetch(ticket.url, {
            method: 'PUT',
            headers: ticket.headers,
            body: new Uint8Array(pngBytes),
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
          });
          assert.ok(put.status >= 200 && put.status < 300);
          await put.body?.cancel();
          const finalized = await f.call(
            'post',
            `admin/media-uploads/intents/${ticket.id}/finalize`,
            {},
          );
          assert.equal(finalized.status, 200);
          await verifyPreview(data<MediaAsset>(finalized), pngBytes);
          assert.equal(await f.service.client.mediaAsset.count(), 3);
        } finally {
          await cleanupObjects();
        }
      },
      false,
      {},
      undefined,
      {
        storage,
        settings: {
          ...live.storage,
          publicBaseUrl: 'https://api.example.invalid/api/v1/media-assets',
        },
      },
      { settings: fake.settings, transport },
    );
    console.log(
      'PASS: real Nest/Prisma/R2 server image+audio staging, DRAFT finalize/provenance/replay, signed GET bytes and intent/signed PUT/finalize. Upstream providers fake; browser CORS/playback NOT RUN.',
    );
    console.log(
      'PASS: exact run objects deleted/HEAD404 and fixture DB records removed.',
    );
  } finally {
    storage.onModuleDestroy();
    await fake.cleanup();
    if (cleaned) {
      await unlink(ledger);
      await rmdir(dir);
    }
  }
}
void main().catch(() => {
  console.error(
    'BLOCKED/FAIL: Stage5 R2 smoke prerequisites or verification failed; private details suppressed. Exact cleanup ledger is retained if cleanup did not finish.',
  );
  process.exitCode = 1;
});

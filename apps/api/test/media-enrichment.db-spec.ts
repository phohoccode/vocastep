import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import { FakeStorageProvider } from './support/memory-media';
import {
  FakeMediaProvider,
  fakeMediaConfiguration,
  commonsPage,
} from './support/fake-media-provider';
import type { MediaEnrichmentSettings } from '../src/config/media-enrichment-settings';
import type { MediaAsset } from '../src/generated/prisma/client';
import { MediaEnrichmentRepository } from '../src/media-enrichment/media-enrichment.repository';
import { MediaEnrichmentException } from '../src/media-enrichment/media-enrichment.error';
type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface Operation {
  id: string;
  status: string;
  media: MediaAsset;
  reservedCharacters: number;
}
const body = <T>(response: { body: unknown }) =>
  (response.body as { data: T }).data;
const error = (response: { body: unknown }) =>
  (response.body as { error: { code: string } }).error.code;
const post = (f: Fixture, path: string, input: object, key = randomUUID()) =>
  request(f.app.getHttpServer())
    .post('/api/v1/admin/media-enrichment/' + path)
    .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
    .set('Origin', 'http://localhost:3000')
    .set('Idempotency-Key', key)
    .set('X-Request-ID', 'stage5-db')
    .send(input);
const imageBody = (senseId: string) => ({
  senseId,
  candidateId: '333',
  provider: 'WIKIMEDIA',
  confirmRights: true,
  verificationEvidence:
    'Synthetic source page checked; author/license/SA/personality and derivative rights reviewed for intended commercial reuse.',
  altText: 'River bank in a synthetic test illustration',
});
const ttsBody = (entryId: string) => ({
  entryId,
  locale: 'en-US',
  voice: 'en-US-Standard-A',
  format: 'MP3',
  speakingRate: 1,
  confirmRights: true,
});
async function fixture(
  run: (
    f: Fixture,
    transport: FakeMediaProvider,
    storage: FakeStorageProvider,
    settings: MediaEnrichmentSettings,
  ) => Promise<void>,
  overrides: Partial<MediaEnrichmentSettings> = {},
) {
  const config = await fakeMediaConfiguration(),
    transport = new FakeMediaProvider(),
    storage = new FakeStorageProvider();
  const settings = { ...config.settings, ...overrides };
  try {
    await adminFixture(
      (f) => run(f, transport, storage, settings),
      false,
      {},
      undefined,
      {
        storage,
        settings: {
          endpoint: 'https://storage.example.invalid',
          region: 'auto',
          bucket: 'offline-fixtures',
          accessKeyId: 'synthetic',
          secretAccessKey: 'synthetic',
          publicBaseUrl: 'https://api.example.invalid/api/v1/media-assets',
          uploadSeconds: 300,
          imageBytes: 5242880,
          audioBytes: 26214400,
        },
      },
      { settings, transport },
    );
  } finally {
    await config.cleanup();
  }
}
void describe('Stage5 actual Nest/Prisma/MariaDB; fake HTTPS upstream and object storage', () => {
  void it('07K: returns safe previews without granting import rights; missing metadata, unknown, NC, SVG and share-alike confirmation stay enforced', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('07k rights'),
        sense = await f.createSense(entry.id);
      const input = imageBody(sense.id);
      const blocked = [
        commonsPage(
          333,
          'CC BY-NC 4.0',
          'https://creativecommons.org/licenses/by-nc/4.0/',
        ),
        commonsPage(333, '', ''),
        commonsPage(),
        commonsPage(),
      ];
      blocked[2].imageinfo[0].extmetadata.Artist.value = '';
      blocked[3].imageinfo[0].mime = 'image/svg+xml';
      for (const page of blocked) {
        page.imageinfo[0].thumburl =
          'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Offline.png/330px-Offline.png';
        transport.page = page;
        const search = await f.call(
          'get',
          `admin/media-enrichment/images/search?senseId=${sense.id}`,
        );
        assert.equal(search.status, 200);
        const candidate = body<{
          candidates: { previewUrl: string; rightsStatus: string }[];
        }>(search).candidates[0];
        assert.equal(candidate.rightsStatus, 'BLOCKED');
        assert.equal(
          new URL(candidate.previewUrl).hostname,
          'thumb.wikimedia.org',
        );
        const imported = await post(f, 'images/import', {
          ...input,
          acceptShareAlike: true,
        });
        assert.equal(imported.status, 409);
        assert.equal(error(imported), 'IMAGE_RIGHTS_BLOCKED');
      }
      transport.page = commonsPage(
        333,
        'CC BY-SA 3.0',
        'https://creativecommons.org/licenses/by-sa/3.0',
      );
      const sourcePageUrl =
        'https://commons.wikimedia.org/wiki/File:Offline_river_bank.png';
      const imageInfo = {
        ...transport.page.imageinfo[0],
        descriptionurl: sourcePageUrl,
        extmetadata: {
          ...transport.page.imageinfo[0].extmetadata,
          Restrictions: { value: '<b>Trademark review required</b>' },
        },
      };
      transport.page = { ...transport.page, imageinfo: [imageInfo] };
      const noShareAlike = await post(f, 'images/import', input);
      assert.equal(noShareAlike.status, 409);
      assert.equal(error(noShareAlike), 'SHARE_ALIKE_CONFIRMATION_REQUIRED');
      assert.equal(
        (await post(f, 'images/import', { ...input, confirmRights: false }))
          .status,
        400,
      );
      assert.equal(
        (await post(f, 'images/import', { ...input, verificationEvidence: '' }))
          .status,
        400,
      );
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 0);
      const imported = await post(f, 'images/import', {
        ...input,
        acceptShareAlike: true,
      });
      assert.equal(imported.status, 200);
      const media = body<Operation>(imported).media;
      assert.equal(media.status, 'DRAFT');
      assert.equal(media.publicUrl, null);
      const provenance = media.enrichmentProvenance as Record<string, unknown>;
      assert.equal(
        provenance.licenseUrl,
        'https://creativecommons.org/licenses/by-sa/3.0/',
      );
      assert.equal(
        provenance.verificationStatus,
        'PROVIDER_METADATA_UNVERIFIED',
      );
      assert.equal(provenance.rightsVerified, true);
      assert.equal(provenance.acceptShareAlike, true);
      assert.equal(provenance.title, transport.page.title);
      assert.equal(provenance.creator, 'Synthetic fixture author');
      assert.equal(provenance.sourcePageUrl, sourcePageUrl);
      assert.equal(
        provenance.providerRestrictions,
        'Trademark review required',
      );
      assert.deepEqual(provenance.restrictions, [
        'SHARE_ALIKE',
        'ADDITIONAL_RIGHTS_REVIEW',
        'SOURCE_AND_PERSONAL_RIGHTS_REVIEW',
      ]);
      assert.equal(provenance.attributionText, media.attribution);
      assert.equal(media.license, 'CC BY-SA 3.0');
      const stored = await f.service.client.mediaAsset.findUniqueOrThrow({
        where: { id: media.id },
      });
      assert.deepEqual(stored.enrichmentProvenance, media.enrichmentProvenance);
      const saved =
        await f.service.client.mediaEnrichmentOperation.findUniqueOrThrow({
          where: { id: body<Operation>(imported).id },
        });
      assert.equal(
        typeof (saved.input as Record<string, unknown>).fingerprint,
        'string',
      );
      assert.equal(provenance.operationId, saved.id);
    });
  });
  void it('07K: metadata changes invalidate retry source fingerprint before a second download', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('07k fingerprint'),
        sense = await f.createSense(entry.id);
      const send = transport.send.bind(transport);
      let downloads = 0;
      transport.send = (url, options) => {
        if (url.hostname === 'upload.wikimedia.org') {
          downloads++;
          return Promise.resolve({
            status: 404,
            headers: {},
            body: Buffer.alloc(0),
          });
        }
        return send(url, options);
      };
      const failed = await post(f, 'images/import', imageBody(sense.id));
      assert.equal(failed.status, 404);
      const operation =
        await f.service.client.mediaEnrichmentOperation.findFirstOrThrow({
          where: { ownerId: f.owned.users[0] },
        });
      const initialDownloads = downloads;
      transport.page.imageinfo[0].extmetadata.Artist.value =
        'Different synthetic source author';
      const retry = await post(f, `operations/${operation.id}/retry`, {});
      assert.equal(retry.status, 409);
      assert.equal(error(retry), 'SOURCE_VERSION_CHANGED');
      assert.equal(downloads, initialDownloads);
      assert.equal(await f.service.client.mediaAsset.count(), 0);
    });
  });
  void it('07K: rejects HTML pretending to be a PNG and oversized bytes without finalizing public media', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('07k hostile bytes'),
        sense = await f.createSense(entry.id);
      const send = transport.send.bind(transport);
      const html = Buffer.from('<html><script>alert(1)</script></html>');
      transport.page.imageinfo[0].sha1 = (await import('node:crypto'))
        .createHash('sha1')
        .update(html)
        .digest('hex');
      transport.send = (url, options) =>
        url.hostname === 'upload.wikimedia.org'
          ? Promise.resolve({
              status: 200,
              headers: {
                'content-type': 'image/png',
                'content-length': String(html.length),
              },
              body: html,
            })
          : send(url, options);
      const response = await post(f, 'images/import', imageBody(sense.id));
      assert.equal(response.status >= 400, true);
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      assert.equal(
        await f.service.client.vocabularySense.count({
          where: { id: sense.id, imageMediaId: { not: null } },
        }),
        0,
      );
      const extra = await f.createEntry('07k oversize'),
        extraSense = await f.createSense(extra.id);
      transport.send = (url, options) => {
        if (url.hostname === 'upload.wikimedia.org')
          throw new MediaEnrichmentException('PROVIDER_SIZE_EXCEEDED', 413);
        return send(url, options);
      };
      const oversize = await post(f, 'images/import', imageBody(extraSense.id));
      assert.equal(oversize.status, 413);
      assert.equal(error(oversize), 'PROVIDER_SIZE_EXCEEDED');
      assert.equal(await f.service.client.mediaAsset.count(), 0);
    });
  });
  void it('bounds explicit image retries and refuses a changed source fingerprint before downloading', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('bounded retry'),
        sense = await f.createSense(entry.id),
        send = transport.send.bind(transport);
      transport.send = (url, options) =>
        url.hostname === 'upload.wikimedia.org'
          ? Promise.resolve({ status: 404, headers: {}, body: Buffer.alloc(0) })
          : send(url, options);
      const input = imageBody(sense.id),
        key = randomUUID();
      assert.equal((await post(f, 'images/import', input, key)).status, 404);
      const operation = body<Operation>(
        await post(f, 'images/import', input, key),
      );
      const sha = transport.page.imageinfo[0].sha1;
      transport.page.imageinfo[0].sha1 = '0'.repeat(40);
      const changed = await post(f, `operations/${operation.id}/retry`, {});
      assert.equal(changed.status, 409);
      assert.equal(error(changed), 'SOURCE_VERSION_CHANGED');
      transport.page.imageinfo[0].sha1 = sha;
      for (let i = 0; i < 3; i++)
        assert.equal(
          (await post(f, `operations/${operation.id}/retry`, {})).status,
          404,
        );
      const limited = await post(f, `operations/${operation.id}/retry`, {});
      assert.equal(limited.status, 409);
      assert.equal(error(limited), 'IMAGE_RETRY_LIMIT');
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 1);
    });
  });
  void it('retries a failed image download with the same operation, validates source version and cannot create a duplicate', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('retry image'),
        sense = await f.createSense(entry.id);
      const send = transport.send.bind(transport);
      let failing = true;
      transport.send = (url, options) =>
        url.hostname === 'upload.wikimedia.org' && failing
          ? Promise.resolve({ status: 503, headers: {}, body: Buffer.alloc(0) })
          : send(url, options);
      const key = randomUUID(),
        input = imageBody(sense.id);
      assert.equal((await post(f, 'images/import', input, key)).status, 503);
      const failed = body<Operation>(
        await post(f, 'images/import', input, key),
      );
      assert.equal(failed.status, 'FAILED');
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      failing = false;
      const attempts = await Promise.all([
        post(f, `operations/${failed.id}/retry`, {}),
        post(f, `operations/${failed.id}/retry`, {}),
      ]);
      assert.ok(attempts.every((r) => r.status === 200 || r.status === 409));
      const retried = await post(f, `operations/${failed.id}/retry`, {});
      assert.equal(retried.status, 200);
      assert.equal(body<Operation>(retried).id, failed.id);
      assert.equal(body<Operation>(retried).status, 'SUCCEEDED');
      assert.equal(
        (await post(f, `operations/${failed.id}/retry`, {})).status,
        200,
      );
      assert.equal(await f.service.client.mediaAsset.count(), 1);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 1);
    });
  });
  void it('search is read-only; explicit image import stores provenance DRAFT once; review/link and publication gates remain enforced', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('river'),
        sense = await f.createSense(entry.id),
        otherEntry = await f.createEntry('another river'),
        other = await f.createSense(otherEntry.id);
      const search = await f.call(
        'get',
        `admin/media-enrichment/images/search?senseId=${sense.id}`,
      );
      assert.equal(search.status, 200);
      assert.match(body<{ query: string }>(search).query, /nghĩa minh họa/);
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 0);
      const key = randomUUID(),
        input = imageBody(sense.id);
      const first = await post(f, 'images/import', input, key);
      assert.equal(first.status, 200);
      const operation = body<Operation>(first),
        media = operation.media;
      assert.equal(operation.status, 'SUCCEEDED');
      assert.equal(media.status, 'DRAFT');
      assert.equal(media.type, 'IMAGE');
      assert.equal(media.publicUrl, null);
      assert.equal(media.reviewedAt, null);
      assert.equal(
        (media.enrichmentProvenance as { senseId: string }).senseId,
        sense.id,
      );
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: sense.id },
          })
        ).imageMediaId,
        null,
      );
      const calls = transport.calls.length;
      assert.equal((await post(f, 'images/import', input, key)).status, 200);
      assert.equal(transport.calls.length, calls);
      assert.equal(await f.service.client.mediaAsset.count(), 1);
      assert.equal((await post(f, 'images/import', input)).status, 409);
      assert.equal(
        error(
          await post(f, 'images/import', { ...input, altText: 'Changed' }, key),
        ),
        'IDEMPOTENCY_CONFLICT',
      );
      assert.equal(
        (
          await f.call(
            'get',
            `admin/media-enrichment/operations/${operation.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        403,
      );
      await f.service.client.user.update({
        where: { id: f.owned.users[1] },
        data: { role: 'ADMIN' },
      });
      const foreign = await f.call(
        'get',
        `admin/media-enrichment/operations/${operation.id}`,
        undefined,
        'STUDENT',
      );
      assert.equal(foreign.status, 404);
      assert.equal(error(foreign), 'OPERATION_NOT_FOUND');
      assert.equal(
        (
          await f.call(
            'post',
            `admin/media-enrichment/operations/${operation.id}/retry`,
            {},
            'STUDENT',
          )
        ).status,
        404,
      );
      await f.service.client.user.update({
        where: { id: f.owned.users[1] },
        data: { role: 'STUDENT' },
      });
      await f.service.client.mediaAsset.update({
        where: { id: media.id },
        data: { storageScope: '0'.repeat(64) },
      });
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-senses/${sense.id}`, {
            imageMediaId: media.id,
          })
        ).status,
        400,
      );
      await f.service.client.mediaAsset.update({
        where: { id: media.id },
        data: { storageScope: media.storageScope },
      });
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-senses/${other.id}`, {
            imageMediaId: media.id,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
            pronunciationAudioId: media.id,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-senses/${sense.id}`, {
            imageMediaId: media.id,
          })
        ).status,
        200,
      );
      assert.equal(
        (await f.call('get', `media-assets/${media.id}`)).status,
        404,
      );
      assert.equal(
        (await f.call('get', `admin/media-uploads/${media.id}/preview`)).status,
        200,
      );
      await f.call('patch', `admin/media-assets/${media.id}`, {
        license: 'unverified replacement',
      });
      assert.equal(
        (await f.call('post', `admin/media-assets/${media.id}/approve`, {}))
          .status,
        400,
      );
      await f.call('patch', `admin/media-assets/${media.id}`, {
        license: 'CC BY 4.0',
      });
      await f.call('patch', `admin/media-assets/${media.id}`, {
        attribution: 'Removed required attribution',
      });
      assert.equal(
        (await f.call('post', `admin/media-assets/${media.id}/approve`, {}))
          .status,
        400,
      );
      await f.call('patch', `admin/media-assets/${media.id}`, {
        attribution: media.attribution,
      });
      assert.equal(
        (await f.call('post', `admin/media-assets/${media.id}/approve`, {}))
          .status,
        200,
      );
      assert.equal(
        (await f.call('get', `media-assets/${media.id}`)).status,
        200,
      );
      const topic = await f.createTopic('incomplete');
      assert.equal(
        (await f.call('post', `admin/topics/${topic.id}/publish`, {})).status,
        400,
      );
      assert.equal(
        (
          await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: entry.id },
          })
        ).status,
        'DRAFT',
      );
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: topic.id },
          })
        ).status,
        'DRAFT',
      );
    });
  });
  void it('generates only current entry headword; concurrent/replayed key never synthesizes twice; audio links only to intended entry', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('river bank'),
        other = await f.createEntry('other');
      const estimate = { ...ttsBody(entry.id) };
      delete (estimate as { confirmRights?: boolean }).confirmRights;
      const estimated = await post(f, 'tts/estimate', estimate);
      assert.equal(estimated.status, 200);
      assert.equal(body<{ text: string }>(estimated).text, entry.headword);
      assert.equal(
        body<{ priceStatus: string }>(estimated).priceStatus,
        'UNKNOWN',
      );
      const key = randomUUID(),
        input = ttsBody(entry.id);
      const responses = await Promise.all([
        post(f, 'tts/generate', input, key),
        post(f, 'tts/generate', input, key),
      ]);
      assert.ok(responses.every((r) => r.status === 200 || r.status === 409));
      const settled = await post(f, 'tts/generate', input, key);
      assert.equal(settled.status, 200);
      const operation = body<Operation>(settled);
      assert.equal(operation.status, 'SUCCEEDED');
      assert.equal(transport.syntheses, 1);
      assert.equal(operation.media.status, 'DRAFT');
      assert.equal(operation.media.type, 'AUDIO');
      assert.equal(
        operation.reservedCharacters,
        [...(entry.headword as string)].length * 2,
      );
      const sent = transport.calls.find((c) =>
        c.path.endsWith('text:synthesize'),
      )!;
      assert.equal(
        (JSON.parse(sent.body!) as { input: { text: string } }).input.text,
        entry.headword,
      );
      assert.equal(
        (
          await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: entry.id },
          })
        ).pronunciationAudioId,
        null,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${other.id}`, {
            pronunciationAudioId: operation.media.id,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
            pronunciationAudioId: operation.media.id,
          })
        ).status,
        200,
      );
      assert.equal((await post(f, 'tts/generate', input)).status, 409);
      assert.equal(transport.syntheses, 1);
      assert.equal(await f.service.client.mediaAsset.count(), 1);
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
            headword: String(entry.headword) + ' changed',
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
            headword: String(entry.headword) + ' changed',
            pronunciationAudioId: null,
          })
        ).status,
        200,
      );
    });
  });
  void it('requires a separate share-alike acknowledgement and enforces durable daily request caps', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('share alike'),
        sense = await f.createSense(entry.id);
      transport.page = commonsPage(
        333,
        'CC BY-SA 4.0',
        'https://creativecommons.org/licenses/by-sa/4.0/',
      );
      const rejected = await post(f, 'images/import', imageBody(sense.id));
      assert.equal(rejected.status, 409);
      assert.equal(error(rejected), 'SHARE_ALIKE_CONFIRMATION_REQUIRED');
      // A failed rights check never downloaded bytes or consumed an ingest identity.
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 0);
      assert.equal(
        (
          await post(f, 'images/import', {
            ...imageBody(sense.id),
            acceptShareAlike: true,
          })
        ).status,
        200,
      );
      const nextEntry = await f.createEntry('acknowledged'),
        nextSense = await f.createSense(nextEntry.id);
      const accepted = await post(f, 'images/import', {
        ...imageBody(nextSense.id),
        acceptShareAlike: true,
      });
      assert.equal(accepted.status, 200);
      assert.equal(body<Operation>(accepted).media.status, 'DRAFT');
    });
    await fixture(
      async (f, transport) => {
        const one = await f.createEntry('one'),
          two = await f.createEntry('two');
        const responses = await Promise.all([
          post(f, 'tts/generate', ttsBody(one.id)),
          post(f, 'tts/generate', ttsBody(two.id)),
        ]);
        assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429]);
        assert.equal(
          error(responses.find((r) => r.status === 429)!),
          'MEDIA_ENRICHMENT_BUDGET_EXCEEDED',
        );
        assert.equal(transport.syntheses, 1);
        assert.equal(
          await f.service.client.mediaEnrichmentOperation.count(),
          1,
        );
      },
      { dailyRequests: 1 },
    );
  });
  void it('blocks restricted/missing source and wrong targets with safe structured HTTP errors and no assets', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('rights'),
        sense = await f.createSense(entry.id);
      transport.page = commonsPage(
        333,
        'CC BY-NC 4.0',
        'https://creativecommons.org/licenses/by-nc/4.0/',
      );
      const blocked = await post(f, 'images/import', imageBody(sense.id));
      assert.equal(blocked.status, 409);
      assert.equal(error(blocked), 'IMAGE_RIGHTS_BLOCKED');
      assert.ok(
        !transport.calls.some((c) => c.host === 'upload.wikimedia.org'),
      );
      transport.missing = true;
      const missing = await post(f, 'images/import', {
        ...imageBody(sense.id),
        candidateId: '444',
      });
      assert.equal(missing.status, 404);
      assert.equal(error(missing), 'PROVIDER_NOT_FOUND');
      const badTarget = await post(
        f,
        'images/import',
        imageBody('missing-target'),
      );
      assert.equal(badTarget.status, 404);
      assert.equal(error(badTarget), 'TARGET_NOT_FOUND');
      assert.equal(await f.service.client.mediaAsset.count(), 0);
    });
  });
  void it('reserves character budget atomically before paid calls and rejects unsupported voices', async () => {
    await fixture(
      async (f, transport) => {
        const entry = await f.createEntry('budget');
        const result = await post(f, 'tts/generate', ttsBody(entry.id));
        assert.equal(result.status, 429);
        assert.equal(error(result), 'MEDIA_ENRICHMENT_BUDGET_EXCEEDED');
        assert.equal(transport.calls.length, 0);
        assert.equal(
          await f.service.client.mediaEnrichmentOperation.count(),
          0,
        );
      },
      { dailyCharacters: 1 },
    );
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('voice');
      const result = await post(f, 'tts/generate', {
        ...ttsBody(entry.id),
        voice: 'en-US-Standard-Z',
      });
      assert.equal(result.status, 400);
      assert.equal(error(result), 'TTS_UNSUPPORTED_VOICE');
      assert.equal(transport.syntheses, 0);
    });
  });
  void it('retains ambiguous synthesis outcome without duplicate charges; reconciles an already finalized asset after response-loss', async () => {
    await fixture(async (f, transport) => {
      const entry = await f.createEntry('unknown'),
        input = ttsBody(entry.id),
        key = randomUUID();
      transport.synthesisStatus = 503;
      assert.equal((await post(f, 'tts/generate', input, key)).status, 503);
      assert.equal(transport.syntheses, 1);
      const replay = await post(f, 'tts/generate', input, key);
      assert.equal(replay.status, 200);
      const operation = body<Operation>(replay);
      assert.equal(operation.status, 'UNKNOWN');
      assert.equal(
        (await post(f, `operations/${operation.id}/retry`, {})).status,
        409,
      );
      assert.equal(transport.syntheses, 1);
      transport.synthesisStatus = 200;
      const secondEntry = await f.createEntry('recover'),
        secondKey = randomUUID();
      const repo = f.app.get(MediaEnrichmentRepository),
        complete = repo.complete.bind(repo);
      let fail = true;
      repo.complete = async (...args) => {
        if (fail) {
          fail = false;
          throw new Error('Synthetic lost receipt');
        }
        return complete(...args);
      };
      const failedReceipt = await post(
        f,
        'tts/generate',
        ttsBody(secondEntry.id),
        secondKey,
      );
      assert.equal(failedReceipt.status, 500);
      const pending = body<Operation>(
        await post(f, 'tts/generate', ttsBody(secondEntry.id), secondKey),
      );
      const generated = transport.syntheses;
      const recovered = await post(f, `operations/${pending.id}/retry`, {});
      assert.equal(recovered.status, 200);
      assert.equal(body<Operation>(recovered).status, 'SUCCEEDED');
      assert.equal(transport.syntheses, generated);
      assert.equal(await f.service.client.mediaAsset.count(), 1);
    });
  });
});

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
import { pngBytes } from './support/fake-media-provider';
import { MediaService } from '../src/media/media.service';
import { createHash } from 'node:crypto';
import { Prisma } from '../src/generated/prisma/client';
import type { AutoTarget } from '../src/media-auto/media-auto.types';
type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface Plan {
  revision: string;
  counts: Record<string, number>;
  items: AutoTarget[];
  learningReady: boolean;
  meta: { total: number };
}
interface Summary {
  id: string;
  status: string;
  counts: { total: number; pending: number; failed: number };
}
interface Item extends AutoTarget {
  id: string;
  operationId: string | null;
  status: string;
  errors: string[];
}
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const post = (
  f: Fixture,
  path: string,
  input: object = {},
  key = randomUUID(),
) =>
  request(f.app.getHttpServer())
    .post('/api/v1/admin/' + path)
    .set('Origin', 'http://localhost:3000')
    .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
    .set('Idempotency-Key', key)
    .send(input);
async function fixture(
  work: (
    f: Fixture,
    provider: FakeMediaProvider,
    storage: FakeStorageProvider,
  ) => Promise<void>,
  enabled = true,
) {
  const config = await fakeMediaConfiguration(),
    provider = new FakeMediaProvider(),
    storage = new FakeStorageProvider();
  try {
    await adminFixture(
      async (f) => {
        try {
          await work(f, provider, storage);
        } catch (e) {
          if (e instanceof assert.AssertionError)
            console.error(
              '07Q assertion:',
              e.message,
              e.stack?.match(/media-auto.db-spec.ts:\d+:\d+/)?.[0],
            );
          throw e;
        }
      },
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
      { settings: { ...config.settings, enabled }, transport: provider },
    );
  } finally {
    await config.cleanup();
  }
}
async function linked(f: Fixture, count: number, sameEntry = false) {
  const topic = await f.createTopic('auto-' + count + '-' + Number(sameEntry));
  let first = '';
  for (let i = 0; i < count; i++) {
    const entry =
      sameEntry && first
        ? await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: first },
          })
        : await f.service.client.vocabularyEntry.create({
            data: {
              headword: f.namespace + ' word ' + count + ' ' + i,
              normalizedHeadword:
                f.namespace + '-' + count + '-' + i + '-' + Number(sameEntry),
            },
          });
    if (!first) first = entry.id;
    if (!f.owned.entries.includes(entry.id)) f.owned.entries.push(entry.id);
    const sense = await f.service.client.vocabularySense.create({
      data: {
        entryId: entry.id,
        cefrLevel: 'A1',
        meaningVi: 'nghĩa ' + i,
        definitionEn: 'specific object ' + i,
        partOfSpeech: 'noun',
      },
    });
    f.owned.senses.push(sense.id);
    await f.service.client.topicVocabulary.create({
      data: { topicId: topic.id, vocabularySenseId: sense.id, displayOrder: i },
    });
  }
  return topic.id;
}
async function plan(f: Fixture, topic: string) {
  const r = await f.call(
    'get',
    `admin/topics/${topic}/media-auto/plan?limit=50`,
  );
  assert.equal(r.status, 200);
  return data<Plan>(r);
}
async function start(
  f: Fixture,
  topic: string,
  modes = ['REUSE', 'IMAGE_SEARCH'],
  extra: object = {},
) {
  const p = await plan(f, topic),
    input = { revision: p.revision, modes, ...extra };
  const r = await post(f, `topics/${topic}/media-auto/runs`, input);
  assert.equal(r.status, 200);
  return { run: data<Summary>(r), input };
}
const tts = {
  locale: 'en-US',
  voice: 'en-US-Standard-A',
  speakingRate: 1,
  format: 'MP3',
  confirmRights: true,
};

void describe('07Q actual Nest/Prisma/local DB; fake provider/storage boundary', () => {
  void it('distinguishes DB references from verified objects, DRAFT/REJECTED and explicit replacement consent', async () => {
    await fixture(async (f, _provider, storage) => {
      const topic = await linked(f, 1),
        target = (await plan(f, topic)).items.find((i) => i.type === 'IMAGE')!;
      const asset = await f.app.get(MediaService).ingest(
        f.owned.users[0],
        {
          requestId: randomUUID(),
          type: 'IMAGE',
          filename: 'fixture.png',
          mimeType: 'image/png',
          byteSize: pngBytes.length,
          sha256: createHash('sha256').update(pngBytes).digest('hex'),
          source: 'Independent isolated author',
          license: 'Fixture use only',
          attribution: 'Isolated fixture creator',
          altText: 'A particular isolated object',
        },
        pngBytes,
        {},
      );
      // Empty provenance is not a legal attestation; this manual upload has no
      // upstream provider. Persist null exactly as ordinary upload finalization.
      await f.service.client.mediaAsset.update({
        where: { id: asset.id },
        data: {
          enrichmentProvenance: Prisma.DbNull,
        },
      });
      await f.call('patch', `admin/vocabulary-senses/${target.targetId}`, {
        imageMediaId: asset.id,
      });
      let p = await plan(f, topic);
      assert(
        p.items
          .find((i) => i.type === 'IMAGE')!
          .reasons.includes('MEDIA_DRAFT'),
      );
      await f.call('post', `admin/media-assets/${asset.id}/approve`, {});
      p = await plan(f, topic);
      assert.equal(p.counts.missingImage, 0);
      const { run } = await start(f, topic, ['REUSE']);
      const item = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      ).find((i) => i.type === 'IMAGE')!;
      const other = await f.createMedia('IMAGE');
      await f.call('patch', `admin/vocabulary-senses/${target.targetId}`, {
        imageMediaId: other.id,
      });
      const revision = (await plan(f, topic)).items.find(
        (i) => i.type === 'IMAGE',
      )!.revision;
      const path = `media-auto/runs/${run.id}/items/${item.id}/attach`;
      assert.equal(
        (
          await post(f, path, {
            mediaAssetId: asset.id,
            expectedRevision: revision,
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await post(f, path, {
            mediaAssetId: asset.id,
            expectedRevision: revision,
            expectedExistingMediaId: other.id,
          })
        ).status,
        200,
      );
      await f.call('post', `admin/media-assets/${asset.id}/reject`, {
        reason: 'Fixture review withdrawn',
      });
      assert(
        (await plan(f, topic)).items
          .find((i) => i.type === 'IMAGE')!
          .reasons.includes('MEDIA_REJECTED'),
      );
      assert.equal(
        (
          await f.call('patch', `admin/media-assets/${asset.id}`, {
            altText: 'A particular isolated object re-reviewed',
          })
        ).status,
        200,
      );
      assert.equal(
        (await f.call('post', `admin/media-assets/${asset.id}/approve`, {}))
          .status,
        200,
      );
      storage.objects.delete(asset.storageKey!);
      const broken = await start(f, topic, ['REUSE', 'IMAGE_SEARCH']);
      const brokenItem = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${broken.run.id}/items`),
      ).find((i) => i.type === 'IMAGE')!;
      assert(brokenItem.reasons.includes('STORAGE_OBJECT_MISSING'));
      assert.equal(brokenItem.candidates.length, 0);
      assert.equal(
        (
          await post(f, path, {
            mediaAssetId: asset.id,
            expectedRevision: (await plan(f, topic)).items.find(
              (i) => i.type === 'IMAGE',
            )!.revision,
          })
        ).status,
        409,
      );
    });
  });
  void it('covers 0/1/5/51/101 senses beyond page50, deduplicates Entry audio, GET is read-only', async () => {
    await fixture(async (f, provider) => {
      for (const count of [0, 1, 5, 51, 101]) {
        const topic = await linked(f, count),
          p = await plan(f, topic);
        assert.equal(p.counts.linkedSenses, count);
        assert.equal(p.counts.distinctEntries, count);
        assert.equal(p.counts.missingImage, count);
        assert.equal(p.counts.missingAudio, count);
        assert.equal(p.meta.total, count * 2);
        if (count) {
          const query = p.items.find((i) => i.type === 'IMAGE')!.query!;
          assert(
            query.includes('nghĩa 0') &&
              query.includes('specific object 0') &&
              query.includes('noun A1'),
          );
        }
        const seen = new Set(p.items.map((i) => i.type + i.targetId));
        for (let page = 2; page <= Math.ceil((count * 2) / 50); page++) {
          const r = await f.call(
            'get',
            `admin/topics/${topic}/media-auto/plan?limit=50&page=${page}`,
          );
          data<Plan>(r).items.forEach((i) => seen.add(i.type + i.targetId));
        }
        assert.equal(seen.size, count * 2);
      }
      const topic = await linked(f, 5, true),
        p = await plan(f, topic);
      assert.equal(p.counts.distinctEntries, 1);
      assert.equal(p.counts.missingAudio, 1);
      assert.equal(p.counts.alreadyPlayable, 0);
      assert.equal(p.learningReady, false);
      assert.equal(await f.service.client.mediaAutoRun.count(), 0);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 0);
      assert.equal(provider.calls.length, 0);
    });
  });
  void it('persists bounded runs, same-key replay, changed-body conflict, owner/auth/Origin/DTO gates and lease recovery', async () => {
    await fixture(async (f) => {
      const topic = await linked(f, 5),
        p = await plan(f, topic),
        input = { revision: p.revision, modes: ['REUSE'] },
        key = randomUUID();
      const [a, b] = await Promise.all([
        post(f, `topics/${topic}/media-auto/runs`, input, key),
        post(f, `topics/${topic}/media-auto/runs`, input, key),
      ]);
      assert.equal(a.status, 200);
      assert.equal(
        (
          await post(
            f,
            `topics/${topic}/media-auto/runs`,
            input,
            '00000000-0000-1000-8000-000000000000',
          )
        ).status,
        400,
      );
      assert.equal(b.status, 200);
      const run = data<Summary>(a);
      assert.equal(data<Summary>(b).id, run.id);
      assert.equal(
        (
          await post(
            f,
            `topics/${topic}/media-auto/runs`,
            { ...input, modes: ['IMAGE_SEARCH'] },
            key,
          )
        ).status,
        409,
      );
      assert.equal(
        (await post(f, `topics/${topic}/media-auto/runs`, input)).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `admin/media-auto/runs/${run.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `admin/media-auto/runs/${run.id}`,
            undefined,
            'TEACHER',
          )
        ).status,
        403,
      );
      assert.equal(
        (await f.call('get', `admin/topics/${topic}/media-auto/plan?limit=100`))
          .status,
        400,
      );
      assert.equal(
        (await post(f, `media-auto/runs/${run.id}/process`, { role: 'ADMIN' }))
          .status,
        400,
      );
      await f.service.client.mediaAutoRun.update({
        where: { id: run.id },
        data: { ownerId: f.owned.users[1] },
      });
      assert.equal(
        (await f.call('get', `admin/media-auto/runs/${run.id}`)).status,
        404,
      );
      await f.service.client.mediaAutoRun.update({
        where: { id: run.id },
        data: {
          ownerId: f.owned.users[0],
          leaseToken: randomUUID(),
          leaseUntil: new Date(Date.now() + 60000),
        },
      });
      assert.equal(
        (await post(f, `media-auto/runs/${run.id}/process`)).status,
        409,
      );
      await f.service.client.mediaAutoRun.update({
        where: { id: run.id },
        data: { leaseUntil: new Date(0) },
      });
      const first = data<Summary>(
        await post(f, `media-auto/runs/${run.id}/process`),
      );
      assert.equal(first.counts.pending, 5);
      const second = data<Summary>(
        await post(f, `media-auto/runs/${run.id}/process`),
      );
      assert.equal(second.counts.pending, 0);
      assert.equal(
        (await f.call('get', `admin/media-auto/runs/${run.id}/items?limit=50`))
          .status,
        200,
      );
      const req = request(f.app.getHttpServer())
        .post(`/api/v1/admin/media-auto/runs/${run.id}/process`)
        .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
        .set('Origin', 'https://attacker.example')
        .send({});
      assert.equal((await req).status, 403);
    });
  });
  void it('keeps blocked/unverified Commons candidates as review only and allows explicit reviewed import/approve/attach', async () => {
    await fixture(async (f, provider) => {
      const topic = await linked(f, 1),
        { run } = await start(f, topic);
      provider.page = commonsPage(
        333,
        'CC BY-NC 4.0',
        'https://creativecommons.org/licenses/by-nc/4.0/',
      );
      await post(f, `media-auto/runs/${run.id}/process`);
      let items = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      );
      const image = items.find((i) => i.type === 'IMAGE')!;
      assert.equal(image.status, 'FAILED');
      assert.equal(image.candidates[0].rightsStatus, 'BLOCKED');
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      provider.page = commonsPage();
      await post(f, `media-auto/runs/${run.id}/items/${image.id}/retry`);
      items = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      );
      assert.equal(
        items.find((i) => i.id === image.id)!.candidates[0].reviewStatus,
        'NOT_IMPORTED',
      );
      const imported = await post(f, 'media-enrichment/images/import', {
        senseId: image.targetId,
        candidateId: '333',
        provider: 'WIKIMEDIA',
        confirmRights: true,
        verificationEvidence:
          'Isolated fixture attestation of source and subject rights.',
        altText: 'Synthetic specific object',
      });
      assert.equal(imported.status, 200);
      const asset = data<{ media: { id: string; status: string } }>(
        imported,
      ).media;
      assert.equal(asset.status, 'DRAFT');
      const attachPath = `media-auto/runs/${run.id}/items/${image.id}/attach`;
      assert.equal(
        (
          await post(f, attachPath, {
            mediaAssetId: asset.id,
            expectedRevision: image.revision,
          })
        ).status,
        409,
      );
      assert.equal(
        (await f.call('post', `admin/media-assets/${asset.id}/approve`, {}))
          .status,
        200,
      );
      const current = (await plan(f, topic)).items.find(
        (i) => i.type === 'IMAGE',
      )!;
      const key = randomUUID(),
        attachBody = {
          mediaAssetId: asset.id,
          expectedRevision: current.revision,
        };
      const attached = await post(f, attachPath, attachBody, key);
      assert.equal(attached.status, 200);
      assert.deepEqual(
        data(await post(f, attachPath, attachBody, key)),
        data(attached),
      );
      assert.equal(await f.service.client.mediaAutoAttachment.count(), 1);
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: image.targetId },
          })
        ).imageMediaId,
        asset.id,
      );
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: topic },
          })
        ).status,
        'DRAFT',
      );
      const readiness = data<{ learningReady: boolean }>(
        await f.call('get', `admin/topics/${topic}/readiness`),
      );
      assert.equal(readiness.learningReady, false);
      // Changing the sense meaning invalidates exact-context reuse and attach.
      await f.service.client.vocabularySense.update({
        where: { id: image.targetId },
        data: { meaningVi: 'a different isolated sense', imageMediaId: null },
      });
      const changed = (await plan(f, topic)).items.find(
        (i) => i.type === 'IMAGE',
      )!;
      assert.equal(changed.candidates.length, 0);
      assert.equal(
        (
          await post(f, attachPath, {
            mediaAssetId: asset.id,
            expectedRevision: changed.revision,
          })
        ).status,
        409,
      );
    });
  });
  void it('generates one TTS per Entry, validates budget and keeps audio DRAFT until explicit approval/attach; reuses approved detached provenance', async () => {
    await fixture(async (f, provider) => {
      const topic = await linked(f, 5, true),
        p = await plan(f, topic);
      assert.equal(
        (
          await post(f, `topics/${topic}/media-auto/runs`, {
            revision: p.revision,
            modes: ['TTS'],
            tts,
            maxReservedCharacters: 0,
          })
        ).status,
        409,
      );
      const { run } = await start(f, topic, ['REUSE', 'TTS'], {
        tts,
        maxReservedCharacters: 1000,
      });
      await post(f, `media-auto/runs/${run.id}/process`);
      await post(f, `media-auto/runs/${run.id}/process`);
      const item = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      ).find((i) => i.type === 'AUDIO')!;
      assert.equal(provider.syntheses, 1);
      assert.equal(item.candidates[0].reviewStatus, 'DRAFT');
      const id = item.candidates[0].mediaAssetId!;
      assert.equal(
        (
          await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: item.targetId },
          })
        ).pronunciationAudioId,
        null,
      );
      await f.call('post', `admin/media-assets/${id}/approve`, {});
      const next = await plan(f, topic);
      assert.equal(next.counts.reusableAudio, 1);
      const reuse = await start(f, topic, ['REUSE']);
      const reusedItem = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${reuse.run.id}/items`),
      ).find((i) => i.type === 'AUDIO')!;
      assert.equal(reusedItem.candidates[0].mediaAssetId, id);
      const image = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      ).find((i) => i.type === 'IMAGE')!;
      assert.equal(
        (
          await post(f, `media-auto/runs/${run.id}/items/${image.id}/attach`, {
            mediaAssetId: id,
            expectedRevision: image.revision,
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await post(f, `media-auto/runs/${run.id}/items/${item.id}/attach`, {
            mediaAssetId: id,
            expectedRevision: next.items.find((i) => i.type === 'AUDIO')!
              .revision,
          })
        ).status,
        200,
      );
      assert.equal(provider.syntheses, 1);
      // No-op replay is already covered by exact key. A fresh action cannot
      // attach to content subsequently published through another topic.
      await f.service.client.topic.update({
        where: { id: topic },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      const published = (await plan(f, topic)).items.find(
        (i) => i.type === 'AUDIO',
      )!;
      assert.equal(
        (
          await post(f, `media-auto/runs/${run.id}/items/${item.id}/attach`, {
            mediaAssetId: id,
            expectedRevision: published.revision,
          })
        ).status,
        409,
      );
    });
  });
  void it('retains unknown TTS outcomes across process/retry and never synthesizes again', async () => {
    await fixture(async (f, provider) => {
      const topic = await linked(f, 1),
        { run } = await start(f, topic, ['TTS'], {
          tts,
          maxReservedCharacters: 1000,
        });
      provider.synthesisStatus = 503;
      await post(f, `media-auto/runs/${run.id}/process`);
      const item = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      ).find((i) => i.type === 'AUDIO')!;
      assert.equal(item.status, 'UNKNOWN');
      const calls = provider.syntheses;
      assert.equal(calls, 1);
      await post(f, `media-auto/runs/${run.id}/items/${item.id}/retry`);
      await post(f, `media-auto/runs/${run.id}/items/${item.id}/retry`);
      assert.equal(
        (await post(f, `media-auto/runs/${run.id}/items/${item.id}/retry`))
          .status,
        409,
      );
      assert.equal(provider.syntheses, calls);
      assert.equal(await f.service.client.mediaAsset.count(), 0);
    });
  });
  void it('reports disabled providers per item without fake audio or blocking independent items', async () => {
    await fixture(async (f, provider) => {
      const topic = await linked(f, 1),
        { run } = await start(f, topic, ['IMAGE_SEARCH', 'TTS'], {
          tts,
          maxReservedCharacters: 1000,
        });
      const r = await post(f, `media-auto/runs/${run.id}/process`);
      assert.equal(r.status, 200);
      assert.equal(data<Summary>(r).counts.failed, 2);
      const items = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      );
      assert(
        items.every((i) => i.errors.includes('MEDIA_ENRICHMENT_DISABLED')),
      );
      assert.equal(provider.calls.length, 0);
    }, false);
  });
  void it('rejects stale plans/targets and published dependencies; broken/rejected media is never ready', async () => {
    await fixture(async (f) => {
      const topic = await linked(f, 1),
        p = await plan(f, topic);
      await f.service.client.topic.update({
        where: { id: topic },
        data: { title: 'Updated isolated fixture' },
      });
      assert.equal(
        (
          await post(f, `topics/${topic}/media-auto/runs`, {
            revision: p.revision,
            modes: ['REUSE'],
          })
        ).status,
        409,
      );
      const { run } = await start(f, topic, ['IMAGE_SEARCH']);
      const target = (await plan(f, topic)).items[0];
      await f.service.client.vocabularySense.update({
        where: { id: target.senseId! },
        data: { meaningVi: 'nghĩa đã sửa' },
      });
      await post(f, `media-auto/runs/${run.id}/process`);
      const items = data<Item[]>(
        await f.call('get', `admin/media-auto/runs/${run.id}/items`),
      );
      assert(items.some((i) => i.errors.includes('AUTO_MEDIA_STALE')));
      await f.service.client.topic.update({
        where: { id: topic },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      const published = await plan(f, topic);
      assert(published.items.every((i) => !i.eligible));
      assert.equal(published.learningReady, false);
    });
  });
});

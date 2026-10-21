import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import { authEnvironment } from './support/auth-app';
import { FakeStorageProvider } from './support/memory-media';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface MediaView {
  id: string;
  type: 'IMAGE' | 'AUDIO';
  status: 'DRAFT' | 'APPROVED' | 'ARCHIVED';
  publicUrl: string | null;
  reviewedById: string | null;
  source: string | null;
  createdAt: string;
}
interface EntryView {
  id: string;
  headword: string;
  status: string;
  pronunciationAudioId: string | null;
  pronunciationAudio: MediaView | null;
  senses: {
    id: string;
    cefrLevel: string;
    imageMediaId: string | null;
    imageMedia: MediaView | null;
  }[];
}
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const meta = (r: { body: unknown }) =>
  (
    r.body as {
      meta: { page: number; limit: number; total: number; totalPages: number };
    }
  ).meta;
const failure = (r: { body: unknown }) =>
  (
    r.body as {
      error: { code: string; details: { field: string; codes: string[] }[] };
    }
  ).error;
const library = (f: Fixture, query = '') =>
  f.call('get', `admin/media-assets${query ? '?' + query : ''}`);

void describe('04I media picker: real HTTP/Prisma, isolated data and fake storage only', () => {
  void it('filters/searches IMAGE and AUDIO with 0/1/50/51/103 results, stable pages and server authorization', async () => {
    await adminFixture(async (f) => {
      const expected = new Map<string, string[]>();
      for (const type of ['IMAGE', 'AUDIO'] as const) {
        const ids = Array.from({ length: 105 }, () =>
          randomBytes(12).toString('hex'),
        );
        f.owned.media.push(...ids);
        expected.set(type, ids.slice(0, 103).sort());
        await f.service.client.mediaAsset.createMany({
          data: ids.map((id, i) => ({
            id,
            type,
            status:
              i < 103
                ? ('DRAFT' as const)
                : i === 103
                  ? ('APPROVED' as const)
                  : ('ARCHIVED' as const),
            source: `04I ${type} source-${String(i).padStart(3, '0')} %_ slash\\ quote'" ${i < 50 ? 'set50' : ''} ${i < 51 ? 'set51' : ''}`,
            altText: type === 'IMAGE' ? `Picture label-${i}` : null,
            locale: type === 'AUDIO' ? 'en-GB' : null,
            accent: type === 'AUDIO' ? `Giọng Bắc voice-${i}` : null,
            attribution: `Author-${type}-${i}`,
            license: 'License-only-marker',
            createdAt: new Date('2026-10-21T00:00:00Z'),
          })),
        });
        const base = `type=${type}&status=DRAFT&limit=50`;
        const all: MediaView[] = [];
        for (let page = 1; page <= 3; page++) {
          const r = await library(f, `${base}&page=${page}`);
          assert.equal(r.status, 200);
          assert.deepEqual(meta(r), {
            page,
            limit: 50,
            total: 103,
            totalPages: 3,
          });
          assert.equal(data<MediaView[]>(r).length, page < 3 ? 50 : 3);
          assert(
            data<MediaView[]>(r).every(
              (m) =>
                m.type === type &&
                m.status === 'DRAFT' &&
                m.createdAt === '2026-10-21T00:00:00.000Z',
            ),
          );
          all.push(...data<MediaView[]>(r));
        }
        assert.deepEqual(
          all.map((m) => m.id),
          expected.get(type),
        );
        const repeat = await library(f, `${base}&page=1`);
        assert.deepEqual(
          data<MediaView[]>(repeat).map((m) => m.id),
          all.slice(0, 50).map((m) => m.id),
        );
        for (const [search, count] of [
          ['no-result', 0],
          ['source-000', 1],
          ['set50', 50],
          ['set51', 51],
          ['%_', 103],
          ['slash\\', 103],
          ['quote\'"', 103],
          ["%' OR 1=1 --", 0],
          ['license-ONLY-marker', 103],
          [' en-gb ', type === 'AUDIO' ? 103 : 0],
          ['GIỌNG BẮC', type === 'AUDIO' ? 103 : 0],
          ['voice-102', type === 'AUDIO' ? 1 : 0],
        ] as const) {
          const r = await library(
            f,
            `${base}&search=${encodeURIComponent(search)}`,
          );
          assert.equal(r.status, 200);
          assert.equal(meta(r).total, count);
          assert.equal(data<MediaView[]>(r).length, Math.min(50, count));
        }
        // ID is a literal prefix search; full ID is also supported.
        const selectedId = expected.get(type)![60];
        for (const search of [selectedId, selectedId.slice(0, 16)]) {
          const found = await library(
            f,
            `${base}&search=${encodeURIComponent(search)}`,
          );
          assert.equal(found.status, 200);
          assert.equal(meta(found).total, 1);
          assert.equal(data<MediaView[]>(found)[0].id, selectedId);
        }
        const suffix = await library(
          f,
          `${base}&search=${selectedId.slice(16)}`,
        );
        assert.equal(meta(suffix).total, 0);
        // Search must run before pagination, with count and ordering preserved.
        const searchedPages: string[] = [];
        for (let page = 1; page <= 3; page++) {
          const found = await library(
            f,
            `${base}&search=License-only-marker&page=${page}`,
          );
          assert.equal(meta(found).total, 103);
          searchedPages.push(...data<MediaView[]>(found).map((m) => m.id));
        }
        assert.deepEqual(searchedPages, expected.get(type));
        for (const status of ['APPROVED', 'ARCHIVED']) {
          const r = await library(f, `type=${type}&status=${status}`);
          assert.equal(r.status, 200);
          assert.equal(meta(r).total, 1);
          assert.equal(data<MediaView[]>(r)[0].status, status);
        }
        for (const search of ['', '   ']) {
          const r = await library(
            f,
            `${base}&search=${encodeURIComponent(search)}`,
          );
          assert.equal(meta(r).total, 103);
        }
        assert.deepEqual(data(await library(f, `${base}&page=4`)), []);
      }
      assert.equal(meta(await library(f)).total, 210);
      assert.equal(meta(await library(f)).limit, 20);
      assert.equal(
        meta(await library(f, 'type=IMAGE&search=label-102')).total,
        1,
      );
      assert.equal(
        meta(await library(f, 'type=AUDIO&search=Author-AUDIO-102')).total,
        1,
      );
      assert.equal(
        meta(await library(f, 'search=License-only-marker')).total,
        210,
      );
      for (const query of [
        'page=0',
        'limit=0',
        'limit=51',
        'limit=100',
        'page=invalid',
        'status=PENDING',
        'type=VIDEO',
      ]) {
        const r = await library(f, query);
        assert.equal(r.status, 400);
        assert.equal(failure(r).code, 'VALIDATION_ERROR');
      }
      for (const [role, status] of [
        ['ANONYMOUS', 401],
        ['STUDENT', 403],
        ['TEACHER', 403],
      ] as const) {
        assert.equal(
          (
            await f.call(
              'get',
              'admin/media-assets?type=AUDIO',
              undefined,
              role,
            )
          ).status,
          status,
        );
      }
      const newestId = randomBytes(12).toString('hex');
      f.owned.media.push(newestId);
      await f.service.client.mediaAsset.create({
        data: {
          id: newestId,
          type: 'AUDIO',
          createdAt: new Date('2026-10-22T00:00:00Z'),
        },
      });
      const newest = await library(f, 'type=AUDIO&status=DRAFT&limit=1');
      assert.equal(data<MediaView[]>(newest)[0].id, newestId);
      assert.equal(meta(newest).total, 104);
      const nullFieldSearch = await library(f, `type=AUDIO&search=${newestId}`);
      assert.equal(meta(nullFieldSearch).total, 1);
      const metadata = data<Record<string, unknown>[]>(nullFieldSearch)[0];
      for (const field of [
        'altText',
        'locale',
        'accent',
        'source',
        'license',
        'attribution',
        'publicUrl',
      ])
        assert.equal(metadata[field], null);
      for (const field of ['url', 'headers', 'accessKeyId', 'secretAccessKey'])
        assert.equal(Object.hasOwn(metadata, field), false);
    });
  });

  void it('links/replaces/unlinks exact media and preserves unrelated data, review and publication gates', async () => {
    await adminFixture(async (f) => {
      const topic = await f.createTopic('media-links', 'B1');
      const entry = await f.createEntry('media sparse update');
      const sense = await f.createSense(entry.id, 'B1');
      assert.equal(
        (
          await f.call('post', `admin/topics/${topic.id}/vocabulary`, {
            vocabularySenseId: sense.id,
            displayOrder: 0,
          })
        ).status,
        201,
      );
      const audio = await f.createMedia('AUDIO', false);
      const audio2 = await f.createMedia('AUDIO');
      const image = await f.createMedia('IMAGE', false);
      const image2 = await f.createMedia('IMAGE');
      const before = await f.service.client.vocabularyEntry.findUniqueOrThrow({
        where: { id: entry.id },
      });
      const senseBefore =
        await f.service.client.vocabularySense.findUniqueOrThrow({
          where: { id: sense.id },
        });
      const entryRoute = `admin/vocabulary-entries/${entry.id}`;
      const senseRoute = `admin/vocabulary-senses/${sense.id}`;
      for (const [audioId, imageId] of [
        [audio.id, image.id],
        [audio2.id, image2.id],
        [audio2.id, image2.id],
        [null, null],
      ] as const) {
        assert.equal(
          (await f.call('patch', entryRoute, { pronunciationAudioId: audioId }))
            .status,
          200,
        );
        assert.equal(
          (await f.call('patch', senseRoute, { imageMediaId: imageId })).status,
          200,
        );
        const read = await f.call('get', entryRoute);
        assert.equal(read.status, 200);
        const saved = data<EntryView>(read);
        assert.equal(saved.pronunciationAudioId, audioId);
        assert.equal(saved.pronunciationAudio?.id ?? null, audioId);
        assert.equal(saved.senses[0].imageMediaId, imageId);
        assert.equal(saved.senses[0].imageMedia?.id ?? null, imageId);
        const row = await f.service.client.vocabularyEntry.findUniqueOrThrow({
          where: { id: entry.id },
        });
        const meaning =
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: sense.id },
          });
        assert.deepEqual(
          { ...row, pronunciationAudioId: null, updatedAt: null },
          { ...before, pronunciationAudioId: null, updatedAt: null },
        );
        assert.deepEqual(
          { ...meaning, imageMediaId: null, updatedAt: null },
          { ...senseBefore, imageMediaId: null, updatedAt: null },
        );
      }
      for (const [route, field, wrongId] of [
        [entryRoute, 'pronunciationAudioId', image.id],
        [senseRoute, 'imageMediaId', audio.id],
      ] as const) {
        const wrong = await f.call('patch', route, { [field]: wrongId });
        assert.equal(wrong.status, 400);
        assert.deepEqual(
          failure(wrong).details.map(({ field, codes }) => ({ field, codes })),
          [{ field: 'mediaId', codes: ['mediaTypeMismatch'] }],
        );
        assert.equal(
          (await f.call('patch', route, { [field]: 'missing-media' })).status,
          404,
        );
        for (const [role, status] of [
          ['ANONYMOUS', 401],
          ['STUDENT', 403],
          ['TEACHER', 403],
        ] as const) {
          assert.equal(
            (await f.call('patch', route, { [field]: null }, role)).status,
            status,
          );
        }
      }
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-entries/${audio.id}`, {
            pronunciationAudioId: audio.id,
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await f.call('patch', `admin/vocabulary-senses/${image.id}`, {
            imageMediaId: image.id,
          })
        ).status,
        404,
      );
      // Existing policy permits rejected media for editing; review gate remains authoritative.
      assert.equal(
        (
          await f.call('post', `admin/media-assets/${image.id}/reject`, {
            reason: 'Synthetic review rejection',
          })
        ).status,
        200,
      );
      assert.equal(
        (await f.call('patch', entryRoute, { pronunciationAudioId: audio.id }))
          .status,
        200,
      );
      assert.equal(
        (await f.call('patch', senseRoute, { imageMediaId: image.id })).status,
        200,
      );
      const unready = await f.call(
        'post',
        `admin/topics/${topic.id}/publish`,
        {},
      );
      assert.equal(unready.status, 400);
      assert(
        failure(unready).details.some((d) =>
          d.codes.includes('reviewRequired'),
        ),
      );
      for (const [id, status] of [
        [audio.id, 'DRAFT'],
        [audio2.id, 'APPROVED'],
        [image.id, 'ARCHIVED'],
        [image2.id, 'APPROVED'],
      ] as const) {
        assert.equal(
          (
            await f.service.client.mediaAsset.findUniqueOrThrow({
              where: { id },
            })
          ).status,
          status,
        );
      }
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: topic.id },
          })
        ).status,
        'DRAFT',
      );
      const published = await f.publishable('protected');
      assert.equal(
        (await f.call('post', `admin/topics/${published.topic.id}/publish`, {}))
          .status,
        200,
      );
      for (const [route, field] of [
        [
          `admin/vocabulary-entries/${published.entryIds[0]}`,
          'pronunciationAudioId',
        ],
        [`admin/vocabulary-senses/${published.senseIds[0]}`, 'imageMediaId'],
      ] as const) {
        const locked = await f.call('patch', route, { [field]: null });
        assert.equal(locked.status, 409);
        assert(
          failure(locked).details.some((d) =>
            d.codes.includes('unpublishRequired'),
          ),
        );
      }
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: published.topic.id },
          })
        ).status,
        'PUBLISHED',
      );
    });
  });

  void it('finalizes both upload types before listing/linking, privately previews and explicitly reviews before byte delivery', async () => {
    const storage = new FakeStorageProvider();
    const settings = authEnvironment({
      MEDIA_STORAGE_PROVIDER: 's3',
      MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
      MEDIA_STORAGE_REGION: 'auto',
      MEDIA_STORAGE_BUCKET: 'fixture-bucket',
      MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
      MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
      MEDIA_PUBLIC_BASE_URL: 'https://api.example.invalid/api/v1/media-assets',
    }).MEDIA;
    if (!settings) throw new Error('Missing isolated test storage settings');
    await adminFixture(
      async (f) => {
        const entry = await f.createEntry('upload audio');
        const sense = await f.createSense(entry.id, 'B1');
        const topic = await f.createTopic('uploaded-media', 'B1');
        assert.equal(
          (
            await f.call('post', `admin/topics/${topic.id}/vocabulary`, {
              vocabularySenseId: sense.id,
              displayOrder: 0,
            })
          ).status,
          201,
        );
        for (const type of ['IMAGE', 'AUDIO'] as const) {
          const bytes =
            type === 'IMAGE'
              ? Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
              : Buffer.from('RIFF0000WAVE');
          const mimeType = type === 'IMAGE' ? 'image/png' : 'audio/wav';
          const input = {
            requestId: randomUUID(),
            type,
            filename: type === 'IMAGE' ? 'fixture.png' : 'fixture.wav',
            mimeType,
            byteSize: bytes.length,
            sha256: createHash('sha256').update(bytes).digest('hex'),
            source: `04I uploaded ${type}`,
            attribution: 'Self-authored fixture',
            license: 'Test-only rights assertion',
            ...(type === 'IMAGE'
              ? { altText: 'Specific synthetic picture' }
              : { locale: 'en-GB', accent: 'Synthetic voice' }),
          };
          const created = await f.call(
            'post',
            'admin/media-uploads/intents',
            input,
          );
          assert.equal(created.status, 201);
          const ticket = data<{
            id: string;
            url: string;
            headers: Record<string, string>;
          }>(created);
          assert.match(created.headers['cache-control'], /no-store/);
          assert.equal(ticket.headers['Content-Type'], mimeType);
          assert.match(ticket.url, /^https:\/\//);
          const intent =
            await f.service.client.mediaUploadIntent.findUniqueOrThrow({
              where: { id: ticket.id },
            });
          const route =
            type === 'IMAGE'
              ? `admin/vocabulary-senses/${sense.id}`
              : `admin/vocabulary-entries/${entry.id}`;
          const field =
            type === 'IMAGE' ? 'imageMediaId' : 'pronunciationAudioId';
          assert.equal(meta(await library(f, `type=${type}`)).total, 0);
          assert.equal(
            (await f.call('patch', route, { [field]: ticket.id })).status,
            404,
          );
          assert.equal(
            (await f.call('patch', route, { [field]: intent.assetId })).status,
            404,
          );
          const finish = () =>
            f.call(
              'post',
              `admin/media-uploads/intents/${ticket.id}/finalize`,
              {},
            );
          const missing = await finish();
          assert.equal(missing.status, 409);
          assert.equal(failure(missing).code, 'UPLOAD_MISSING_OBJECT');
          // Emulate only the signed PUT boundary. Real finalize verifies these bytes via HEAD/GET.
          storage.objects.set(intent.pendingKey, {
            data: Buffer.alloc(bytes.length),
            mime: mimeType,
          });
          const corrupt = await finish();
          assert.equal(corrupt.status, 400);
          assert.equal(failure(corrupt).code, 'UPLOAD_METADATA_MISMATCH');
          assert.equal(meta(await library(f, `type=${type}`)).total, 0);
          storage.objects.set(intent.pendingKey, {
            data: bytes,
            mime: mimeType,
          });
          const finalized = await finish();
          assert.equal(finalized.status, 200);
          const asset = data<MediaView>(finalized);
          assert.equal(asset.status, 'DRAFT');
          assert.equal(asset.publicUrl, null);
          assert.equal(asset.reviewedById, null);
          assert.equal(data<MediaView>(await finish()).id, asset.id);
          assert.equal(
            meta(await library(f, `type=${type}&status=DRAFT`)).total,
            1,
          );
          assert.equal(
            (await f.call('patch', route, { [field]: asset.id })).status,
            200,
          );
          const preview = await f.call(
            'get',
            `admin/media-uploads/${asset.id}/preview`,
          );
          assert.equal(preview.status, 200);
          assert.match(preview.headers['cache-control'], /no-store/);
          assert.deepEqual(Object.keys(data<object>(preview)), ['url']);
          assert.match(data<{ url: string }>(preview).url, /^https:\/\//);
          const publicBytes = () =>
            request(f.app.getHttpServer()).get(
              `/api/v1/media-assets/${asset.id}`,
            );
          assert.equal((await publicBytes()).status, 404);
          assert.equal(
            (await f.call('post', `admin/media-assets/${asset.id}/approve`, {}))
              .status,
            200,
          );
          const delivered = await publicBytes();
          assert.equal(delivered.status, 200);
          assert.equal(
            delivered.headers['content-type'].split(';')[0],
            mimeType,
          );
          assert.match(delivered.headers['cache-control'], /no-store/);
          assert.equal(delivered.headers['x-content-type-options'], 'nosniff');
          assert.equal(delivered.headers.location, undefined);
          assert.deepEqual(delivered.body, bytes);
          assert.equal(
            meta(await library(f, `type=${type}&status=APPROVED`)).total,
            1,
          );
          assert.equal(
            (
              await f.call(
                'post',
                `admin/media-uploads/intents/${ticket.id}/cancel`,
                {},
              )
            ).status,
            409,
          );
        }
        const refresh = await f.call(
          'get',
          `admin/vocabulary-entries/${entry.id}`,
        );
        assert.equal(
          data<EntryView>(refresh).pronunciationAudio?.type,
          'AUDIO',
        );
        assert.equal(
          data<EntryView>(refresh).senses[0].imageMedia?.type,
          'IMAGE',
        );
        assert.equal(data<EntryView>(refresh).status, 'DRAFT');
        assert.equal(
          (
            await f.service.client.topic.findUniqueOrThrow({
              where: { id: topic.id },
            })
          ).status,
          'DRAFT',
        );
      },
      false,
      {},
      undefined,
      { settings, storage },
    );
  });
});

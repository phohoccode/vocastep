import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { adminFixture } from './support/admin-fixture';
import { authEnvironment } from './support/auth-app';
import { FakeStorageProvider } from './support/memory-media';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface SenseOption {
  id: string;
  entryId: string;
  meaningVi: string;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  cefrLevel: string;
  status: string;
  entry: { id: string; headword: string; status: string };
}
interface MediaView {
  id: string;
  status: string;
  publicUrl: string | null;
  reviewedById: string | null;
}
const body = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const total = (r: { body: unknown }) =>
  (r.body as { meta: { total: number } }).meta.total;
const codes = (r: { body: unknown }) =>
  (
    r.body as { error: { details: { codes: string[] }[] } }
  ).error.details.flatMap((d) => d.codes);
const options = (f: Fixture, id: string, query = '') =>
  f.call('get', `admin/topics/${id}/sense-options${query ? '?' + query : ''}`);
async function meaning(
  f: Fixture,
  entryId: string,
  label: string,
  level = 'B1',
) {
  const r = await f.call('post', `admin/vocabulary-entries/${entryId}/senses`, {
    meaningVi: label,
    cefrLevel: level,
    partOfSpeech: 'noun',
    exampleSentence: 'Self-authored fixture example.',
  });
  assert.equal(r.status, 201);
  return body<{ id: string; status: string }>(r);
}

void describe('04F Topic editor: real Nest HTTP/Prisma and isolated fixtures', () => {
  void it('pages individual B1 senses beyond50 with display fields, accent/literal search and authoritative eligibility', async () => {
    await adminFixture(async (f) => {
      const topic = await f.createTopic('picker', 'B1');
      const entry = await f.createEntry('café material');
      const ids = Array.from({ length: 55 }, () =>
        randomBytes(12).toString('hex'),
      );
      f.owned.senses.push(...ids);
      await f.service.client.vocabularySense.createMany({
        data: ids.map((id, i) => ({
          id,
          entryId: entry.id,
          meaningVi: `nghĩa tự soạn ${String(i).padStart(2, '0')}`,
          cefrLevel: 'B1' as const,
          status: i % 2 ? ('PUBLISHED' as const) : ('DRAFT' as const),
          partOfSpeech: 'noun',
          exampleSentence: 'A self-authored fixture.',
        })),
      });
      const a1 = await meaning(f, entry.id, 'wrong level', 'A1');
      const archived = await meaning(f, entry.id, 'archived sense');
      assert.equal(
        (
          await f.call(
            'post',
            `admin/vocabulary-senses/${archived.id}/archive`,
            {},
          )
        ).status,
        200,
      );
      const retiredEntry = await f.createEntry('cafe archived entry');
      const retiredSense = await meaning(
        f,
        retiredEntry.id,
        'active sense under archived entry',
      );
      assert.equal(
        (
          await f.call(
            'post',
            `admin/vocabulary-entries/${retiredEntry.id}/archive`,
            {},
          )
        ).status,
        200,
      );
      const page1 = await options(f, topic.id, 'search=cafe&limit=50');
      const page2 = await options(f, topic.id, 'search=cafe&limit=50&page=2');
      assert.equal(page1.status, 200);
      assert.equal(page2.status, 200);
      assert.deepEqual((page1.body as { meta: object }).meta, {
        page: 1,
        limit: 50,
        total: 55,
        totalPages: 2,
      });
      const rows = [
        ...body<SenseOption[]>(page1),
        ...body<SenseOption[]>(page2),
      ];
      assert.equal(rows.length, 55);
      assert.equal(new Set(rows.map((r) => r.id)).size, 55);
      assert.deepEqual(rows.map((r) => r.id).sort(), [...ids].sort());
      assert(
        rows.every(
          (r) =>
            r.cefrLevel === 'B1' &&
            r.partOfSpeech === 'noun' &&
            r.exampleSentence &&
            r.entry.headword.includes('café'),
        ),
      );
      assert(
        !rows.some((r) => [a1.id, archived.id, retiredSense.id].includes(r.id)),
      );
      assert.deepEqual(
        body<SenseOption[]>(
          await options(f, topic.id, 'search=cafe&limit=50'),
        ).map((r) => r.id),
        rows.slice(0, 50).map((r) => r.id),
      );
      const drafts = await options(f, topic.id, 'status=DRAFT&limit=50');
      assert.equal(body<SenseOption[]>(drafts).length, 28);
      const vi = await options(
        f,
        topic.id,
        'search=' + encodeURIComponent('nghĩa tự soạn 54'),
      );
      assert.equal(body<SenseOption[]>(vi)[0].id, ids[54]);
      assert.deepEqual(
        body(await options(f, topic.id, 'search=zz-no-fixture')),
        [],
      );
      const linked = await f.call(
        'post',
        `admin/topics/${topic.id}/vocabulary`,
        { vocabularySenseId: ids[1], displayOrder: 0 },
      );
      assert.equal(linked.status, 201); // PUBLISHED sense can be linked to DRAFT topic.
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: ids[1] },
          })
        ).status,
        'PUBLISHED',
      );
      assert.equal(total(await options(f, topic.id, 'limit=50')), 54);
      const literalEntry = await f.createEntry('literal%_token');
      const literalSense = await meaning(f, literalEntry.id, 'literal marker');
      assert.deepEqual(
        body<SenseOption[]>(
          await options(f, topic.id, 'search=' + encodeURIComponent('%_')),
        ).map((r) => r.id),
        [literalSense.id],
      );
      assert.equal((await options(f, 'missing-topic')).status, 404);
      assert.equal(
        (await f.call('post', `admin/topics/${topic.id}/archive`, {})).status,
        200,
      );
      assert.equal((await options(f, topic.id)).status, 409);
    });
  });

  void it('creates/selects/links/unlinks/reorders without copying IDs and rechecks races, levels, archived content and capacity', async () => {
    await adminFixture(async (f) => {
      const topic = await f.createTopic('links', 'B1');
      const entry = await f.createEntry('new material');
      const first = await meaning(f, entry.id, 'first meaning');
      const second = await meaning(f, entry.id, 'second meaning');
      const third = await meaning(f, entry.id, 'concurrent meaning');
      const attach = (id: string, displayOrder: number) =>
        f.call('post', `admin/topics/${topic.id}/vocabulary`, {
          vocabularySenseId: id,
          displayOrder,
        });
      assert.equal((await attach(first.id, 0)).status, 201);
      const duplicate = await attach(first.id, 1);
      assert.equal(duplicate.status, 409);
      assert(codes(duplicate).includes('duplicate'));
      assert.equal((await attach('missing-sense', 1)).status, 404);
      const wrong = await meaning(f, entry.id, 'A1 sense', 'A1');
      const mismatch = await attach(wrong.id, 1);
      assert.equal(mismatch.status, 400);
      assert(codes(mismatch).includes('levelMismatch'));
      const retired = await meaning(f, entry.id, 'retired meaning');
      assert.equal(
        (
          await f.call(
            'post',
            `admin/vocabulary-senses/${retired.id}/archive`,
            {},
          )
        ).status,
        200,
      );
      const inactive = await attach(retired.id, 1);
      assert.equal(inactive.status, 400);
      assert(codes(inactive).includes('archivedContent'));
      assert.equal((await attach(second.id, 0)).status, 409);
      assert.equal((await attach(second.id, 10)).status, 201);
      assert.equal(
        (
          await f.call(
            'patch',
            `admin/topics/${topic.id}/vocabulary/${first.id}`,
            { displayOrder: 20 },
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `admin/topics/${topic.id}/vocabulary/${second.id}`,
            { displayOrder: 0 },
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `admin/topics/${topic.id}/vocabulary/${first.id}`,
            { displayOrder: 10 },
          )
        ).status,
        200,
      );
      const topicDetail = body<{ vocabulary: { vocabularySenseId: string }[] }>(
        await f.call('get', `admin/topics/${topic.id}`),
      );
      assert.deepEqual(
        topicDetail.vocabulary.map((r) => r.vocabularySenseId),
        [second.id, first.id],
      );
      assert.equal(
        (
          await f.call(
            'delete',
            `admin/topics/${topic.id}/vocabulary/${first.id}`,
          )
        ).status,
        204,
      );
      assert(
        await f.service.client.vocabularySense.findUnique({
          where: { id: first.id },
        }),
      );
      const raced = await Promise.all([
        attach(third.id, 30),
        attach(third.id, 30),
      ]);
      assert.deepEqual(raced.map((r) => r.status).sort(), [201, 409]);
      assert.equal(
        await f.service.client.topicVocabulary.count({
          where: { topicId: topic.id, vocabularySenseId: third.id },
        }),
        1,
      );
      const changeLevel = await f.call('patch', `admin/topics/${topic.id}`, {
        cefrLevel: 'A1',
      });
      assert.equal(changeLevel.status, 400);
      assert(codes(changeLevel).includes('levelMismatch'));
      assert.equal(
        (await f.call('post', `admin/topics/${topic.id}/publish`, {})).status,
        400,
      );
      const stored = await f.service.client.topic.findUniqueOrThrow({
        where: { id: topic.id },
      });
      assert.equal(stored.status, 'DRAFT');
      assert.equal(stored.publishedAt, null);
      // Fixture-only bulk setup proves the maximum without making100 HTTP requests.
      const extra = Array.from({ length: 98 }, () =>
        randomBytes(12).toString('hex'),
      );
      f.owned.senses.push(...extra);
      await f.service.client.vocabularySense.createMany({
        data: extra.map((id) => ({
          id,
          entryId: entry.id,
          meaningVi: 'fixture ' + id,
          cefrLevel: 'B1' as const,
        })),
      });
      await f.service.client.topicVocabulary.createMany({
        data: extra.map((id, i) => ({
          topicId: topic.id,
          vocabularySenseId: id,
          displayOrder: 1000 + i,
        })),
      });
      assert.equal(total(await options(f, topic.id)), 0);
      const full = await attach(first.id, 31);
      assert.equal(full.status, 400);
      assert(codes(full).includes('maximumSenses'));
    });
  });

  void it('uses existing owner-scoped intent/finalize and shared media picker; attaching unapproved cover never approves or publishes', async () => {
    const storage = new FakeStorageProvider();
    const settings = authEnvironment({
      MEDIA_STORAGE_PROVIDER: 's3',
      MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
      MEDIA_STORAGE_REGION: 'auto',
      MEDIA_STORAGE_BUCKET: 'fixture-bucket',
      MEDIA_STORAGE_ACCESS_KEY_ID: 'test-only-id',
      MEDIA_STORAGE_SECRET_ACCESS_KEY: 'test-only-secret',
      MEDIA_PUBLIC_BASE_URL: 'https://api.example.invalid/api/v1/media-assets',
    }).MEDIA;
    if (!settings) throw new Error('Missing isolated storage fixture settings');
    await adminFixture(
      async (f) => {
        const topic = await f.createTopic('cover', 'B1');
        const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
        const input = {
          requestId: randomUUID(),
          type: 'IMAGE',
          filename: 'cover.png',
          mimeType: 'image/png',
          byteSize: png.length,
          sha256: createHash('sha256').update(png).digest('hex'),
          source: 'Self-authored fixture',
          attribution: 'Fixture author',
          license: 'Test-only rights assertion',
          altText: 'Picker cover %_ fixture',
        };
        const created = await f.call(
          'post',
          'admin/media-uploads/intents',
          input,
        );
        assert.equal(created.status, 201);
        const ticket = body<{
          id: string;
          url: string;
          headers: Record<string, string>;
        }>(created);
        assert.equal(ticket.headers['Content-Type'], 'image/png');
        const intent =
          await f.service.client.mediaUploadIntent.findUniqueOrThrow({
            where: { id: ticket.id },
          });
        const cover = (id: string | null) =>
          f.call('patch', `admin/topics/${topic.id}`, { coverMediaId: id });
        assert.equal((await cover(ticket.id)).status, 404);
        assert.equal((await cover(intent.assetId)).status, 404);
        await f.service.client.user.update({
          where: { id: f.owned.users[2] },
          data: { role: 'ADMIN' },
        });
        const foreign = await f.call(
          'post',
          `admin/media-uploads/intents/${ticket.id}/finalize`,
          {},
          'TEACHER',
        );
        assert.equal(foreign.status, 404);
        assert.equal(
          (foreign.body as { error: { code: string } }).error.code,
          'UPLOAD_INVALID_INTENT',
        );
        assert.equal(
          (
            await f.call(
              'post',
              `admin/media-uploads/intents/${ticket.id}/finalize`,
              {},
            )
          ).status,
          409,
        );
        // Only the storage boundary is fake: emulate PUT bytes at the signed pending key.
        storage.objects.set(intent.pendingKey, {
          data: png,
          mime: 'image/png',
        });
        const finalized = await f.call(
          'post',
          `admin/media-uploads/intents/${ticket.id}/finalize`,
          {},
        );
        assert.equal(finalized.status, 200);
        const asset = body<MediaView>(finalized);
        assert.equal(asset.id, intent.assetId);
        assert.equal(asset.status, 'DRAFT');
        assert.equal(asset.publicUrl, null);
        assert.equal(asset.reviewedById, null);
        assert.equal(
          body<{ id: string }>(
            await f.call(
              'post',
              `admin/media-uploads/intents/${ticket.id}/finalize`,
              {},
            ),
          ).id,
          asset.id,
        );
        const preview = await f.call(
          'get',
          `admin/media-uploads/${asset.id}/preview`,
        );
        assert.equal(preview.status, 200);
        assert.match(preview.headers['cache-control'], /no-store/);
        assert.equal((await cover(asset.id)).status, 200);
        const notReady = await f.call(
          'post',
          `admin/topics/${topic.id}/publish`,
          {},
        );
        assert.equal(notReady.status, 400);
        assert(codes(notReady).includes('reviewRequired'));
        assert.equal(
          (
            await f.service.client.mediaAsset.findUniqueOrThrow({
              where: { id: asset.id },
            })
          ).status,
          'DRAFT',
        );
        assert.equal(
          (await f.call('post', `admin/media-assets/${asset.id}/approve`, {}))
            .status,
          200,
        );
        const library = await f.call(
          'get',
          'admin/media-assets?type=IMAGE&status=APPROVED&search=' +
            encodeURIComponent('%_'),
        );
        assert.equal(library.status, 200);
        assert.deepEqual(
          body<MediaView[]>(library).map((m) => m.id),
          [asset.id],
        );
        assert.deepEqual(
          body(
            await f.call('get', 'admin/media-assets?search=no-such-fixture'),
          ),
          [],
        );
        assert.equal(
          (await f.call('get', 'admin/media-assets?search=' + 'x'.repeat(101)))
            .status,
          400,
        );
        const audio = await f.createMedia('AUDIO');
        const wrongType = await cover(audio.id);
        assert.equal(wrongType.status, 400);
        assert(codes(wrongType).includes('mediaTypeMismatch'));
        assert.equal((await cover(null)).status, 200);
        const after = await f.service.client.topic.findUniqueOrThrow({
          where: { id: topic.id },
        });
        assert.equal(after.coverMediaId, null);
        assert.equal(after.status, 'DRAFT');
        assert.equal(after.publishedAt, null);
        assert.equal(
          (await f.call('get', 'admin/media-assets', undefined, 'STUDENT'))
            .status,
          403,
        );
      },
      false,
      {},
      undefined,
      { settings, storage },
    );
  });
});

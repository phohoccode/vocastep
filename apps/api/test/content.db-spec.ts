import assert from 'node:assert/strict';
import { it, describe } from 'node:test';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { verifiedTestDatabaseService } from './support/database-client';
import { databaseFailure } from './support/local-database';
import { authApp } from './support/auth-app';
import { validateEnvironment } from '../src/config/environment';
import { seedContent } from '../src/content/content.seed';
import type {
  Prisma,
  CefrLevel,
  TopicStatus,
  ContentStatus,
} from '../src/generated/prisma/client';

type TopicData = { id: string; slug: string; title: string };
interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
interface Preview {
  senseId: string;
  headword: string;
  meaningVi: string;
  topicLevel: { code: string };
  senseLevel: { code: string };
  image: { url: string } | null;
  audio: { url: string } | null;
}

async function fixture(
  run: (ctx: Awaited<ReturnType<typeof createFixture>>) => Promise<void>,
) {
  const ctx = await createFixture();
  try {
    await run(ctx);
  } catch (error) {
    throw databaseFailure(error, 'content');
  } finally {
    try {
      await ctx.service.client
        .$transaction([
          ctx.service.client.topicVocabulary.deleteMany({
            where: { topicId: { in: ctx.topics } },
          }),
          ctx.service.client.topic.deleteMany({
            where: { id: { in: ctx.topics } },
          }),
          ctx.service.client.vocabularySense.deleteMany({
            where: { id: { in: ctx.senses } },
          }),
          ctx.service.client.vocabularyEntry.deleteMany({
            where: { id: { in: ctx.entries } },
          }),
          ctx.service.client.mediaAsset.deleteMany({
            where: { id: { in: ctx.media } },
          }),
        ])
        .catch(() => {
          throw new Error(
            'Content fixture cleanup failed; details suppressed.',
          );
        });
    } finally {
      await ctx.app.close();
      await ctx.service.onModuleDestroy();
    }
  }
}
async function createFixture() {
  const service = await verifiedTestDatabaseService();
  let app: INestApplication<App>;
  try {
    app = await authApp(
      validateEnvironment({ NODE_ENV: 'test' }),
      undefined,
      service,
    );
  } catch {
    await service.onModuleDestroy();
    throw new Error('Content test app failed.');
  }
  const namespace = 'ct-' + randomBytes(6).toString('hex');
  const topics: string[] = [],
    senses: string[] = [],
    entries: string[] = [],
    media: string[] = [];
  const client = service.client;
  const id = (list: string[]) => {
    const value = randomBytes(12).toString('hex');
    list.push(value);
    return value;
  };
  return {
    service,
    app,
    namespace,
    topics,
    senses,
    entries,
    media,
    topic: async (
      suffix: string,
      level: CefrLevel = 'A1',
      status: TopicStatus = 'PUBLISHED',
      overrides: Partial<Prisma.TopicCreateInput> = {},
    ) =>
      client.topic.create({
        data: {
          id: id(topics),
          slug: `${namespace}-${suffix}`,
          title: `${namespace} ${suffix}`,
          cefrLevel: level,
          status,
          publishedAt: new Date('2026-01-01T00:00:00Z'),
          ...overrides,
        },
      }),
    entry: async () =>
      client.vocabularyEntry.create({
        data: {
          id: id(entries),
          headword: 'light',
          normalizedHeadword: namespace,
        },
      }),
    sense: async (
      entryId: string,
      level: CefrLevel = 'A1',
      status: ContentStatus = 'PUBLISHED',
      meaningVi = 'ánh sáng',
    ) =>
      client.vocabularySense.create({
        data: { id: id(senses), entryId, cefrLevel: level, status, meaningVi },
      }),
    mediaAsset: async (data: Omit<Prisma.MediaAssetCreateInput, 'id'>) =>
      client.mediaAsset.create({ data: { id: id(media), ...data } }),
    get: async (url: string) =>
      request(app.getHttpServer()).get('/api/v1/' + url),
  };
}

void describe('content persistence/public API', () => {
  void it('filters publication/level in DB, literal search, deterministic pages and safe404', () =>
    fixture(async (c) => {
      const first = await c.topic('alpha', 'A1', 'PUBLISHED', {
        displayOrder: 1,
        description: 'literal %_ and back\\slash',
      });
      await c.topic('beta', 'A1', 'PUBLISHED', { displayOrder: 1 });
      await c.topic('other', 'B1');
      const draft = await c.topic('draft', 'A1', 'DRAFT');
      const archived = await c.topic('archived', 'A1', 'ARCHIVED');
      const future = await c.topic('future', 'A1', 'PUBLISHED', {
        publishedAt: new Date('2099-01-01'),
      });
      const unpublished = await c.topic('null', 'A1', 'PUBLISHED', {
        publishedAt: null,
      });
      const list = await c.get(
        `topics?level=A1&search=${c.namespace}&page=1&limit=1`,
      );
      assert.equal(list.status, 200);
      const body = list.body as Page<TopicData>;
      assert.deepEqual(body.meta, {
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
      assert.equal(body.data[0].id, first.id);
      const page2 = await c.get(
        `topics?level=A1&search=${c.namespace}&page=2&limit=1`,
      );
      assert.equal(
        (page2.body as Page<TopicData>).data[0].slug,
        `${c.namespace}-beta`,
      );
      const empty = await c.get(`topics?level=C2&search=${c.namespace}`);
      assert.deepEqual((empty.body as Page<TopicData>).data, []);
      assert.equal((empty.body as Page<TopicData>).meta.total, 0);
      for (const literal of ['%_', 'back\\slash']) {
        const result = await c.get(
          'topics?search=' + encodeURIComponent(literal),
        );
        assert.equal(result.status, 200);
        assert.equal(
          (result.body as Page<TopicData>).data.some((t) => t.id === first.id),
          true,
        );
        assert.equal(
          (result.body as Page<TopicData>).data.some(
            (t) => t.slug === `${c.namespace}-beta`,
          ),
          false,
        );
      }
      const injection = await c.get(
        'topics?search=' + encodeURIComponent("' OR 1=1 --"),
      );
      assert.equal(injection.status, 200);
      assert.equal((injection.body as Page<TopicData>).meta.total, 0);
      for (const slug of [
        draft.slug,
        archived.slug,
        future.slug,
        unpublished.slug,
        `${c.namespace}-unknown`,
      ]) {
        const r = await c.get('topics/' + slug);
        assert.equal(r.status, 404);
        const p = await c.get('topics/' + slug + '/vocabulary-preview');
        assert.equal(p.status, 404);
      }
    }));
  void it('previews exact senses/order and only approved media, omits wrong levels/drafts', () =>
    fixture(async (c) => {
      const client = c.service.client;
      const topic = await c.topic('preview');
      const entry = await c.entry();
      const a = await c.sense(entry.id, 'A1', 'PUBLISHED', 'ánh sáng');
      const b = await c.sense(entry.id, 'A1', 'PUBLISHED', 'đèn');
      const higher = await c.sense(entry.id, 'B1', 'PUBLISHED', 'nhẹ');
      const draft = await c.sense(entry.id, 'A1', 'DRAFT', 'bản nháp');
      for (const [i, sense] of [b, a, higher, draft].entries())
        await client.topicVocabulary.create({
          data: {
            topicId: topic.id,
            vocabularySenseId: sense.id,
            displayOrder: i,
          },
        });
      const image = await c.mediaAsset({
        type: 'IMAGE',
        status: 'APPROVED',
        publicUrl: 'https://media.example.test/light.png',
        altText: 'A lamp',
        storageKey: 'private/key',
      });
      const audio = await c.mediaAsset({
        type: 'AUDIO',
        status: 'DRAFT',
        publicUrl: 'https://media.example.test/light.mp3',
        storageKey: 'private/audio',
      });
      await client.vocabularySense.update({
        where: { id: b.id },
        data: { imageMediaId: image.id },
      });
      await client.vocabularyEntry.update({
        where: { id: entry.id },
        data: { pronunciationAudioId: audio.id, ipa: '/laɪt/' },
      });
      const result = await c.get(`topics/${topic.slug}/vocabulary-preview`);
      assert.equal(result.status, 200);
      const body = result.body as Page<Preview>;
      assert.equal(body.meta.total, 2);
      assert.deepEqual(
        body.data.map((x) => x.senseId),
        [b.id, a.id],
      );
      assert.equal(body.data[0].meaningVi, 'đèn');
      assert.equal(body.data[0].headword, 'light');
      assert.equal(
        body.data[0].image?.url,
        'https://media.example.test/light.png',
      );
      assert.equal(body.data[1].image, null);
      assert.equal(body.data[0].audio, null);
      assert.equal(body.data[0].topicLevel.code, 'A1');
      assert.equal(body.data[0].senseLevel.code, 'A1');
      assert(!JSON.stringify(result.body).includes('private/'));
      await client.mediaAsset.update({
        where: { id: audio.id },
        data: { status: 'APPROVED' },
      });
      const approved = await c.get(
        `topics/${topic.slug}/vocabulary-preview?limit=1&page=1`,
      );
      assert.equal(
        (approved.body as Page<Preview>).data[0].audio?.url,
        'https://media.example.test/light.mp3',
      );
      assert.equal((approved.body as Page<Preview>).meta.totalPages, 2);
      const detail = await c.get(`topics/${topic.slug}`);
      assert.equal(
        (detail.body as { data: { vocabularyCount: number } }).data
          .vocabularyCount,
        2,
      );
    }));
  void it('enforces duplicate slug/pair, reference restrictions and SetNull media', () =>
    fixture(async (c) => {
      const client = c.service.client;
      const topic = await c.topic('unique');
      const entry = await c.entry();
      const sense = await c.sense(entry.id);
      await assert.rejects(c.topic('unique'), { code: 'P2002' });
      await client.topicVocabulary.create({
        data: { topicId: topic.id, vocabularySenseId: sense.id },
      });
      await assert.rejects(
        client.topicVocabulary.create({
          data: {
            topicId: topic.id,
            vocabularySenseId: sense.id,
            displayOrder: 1,
          },
        }),
        { code: 'P2002' },
      );
      await assert.rejects(
        client.vocabularySense.delete({ where: { id: sense.id } }),
        { code: 'P2003' },
      );
      await assert.rejects(client.topic.delete({ where: { id: topic.id } }), {
        code: 'P2003',
      });
      const image = await c.mediaAsset({ type: 'IMAGE' });
      await client.topic.update({
        where: { id: topic.id },
        data: { coverMediaId: image.id },
      });
      await client.mediaAsset.delete({ where: { id: image.id } });
      assert.equal(
        (await client.topic.findUniqueOrThrow({ where: { id: topic.id } }))
          .coverMediaId,
        null,
      );
    }));
  void it('seeds twice without replacing editor content; draft samples stay private', () =>
    fixture(async (c) => {
      const client = c.service.client;
      const beforeEntry = await client.vocabularyEntry.findUnique({
        where: { normalizedHeadword: 'light' },
        include: { senses: true },
      });
      try {
        const result = await seedContent(client, c.namespace);
        assert.equal(result.created, 2);
        const topics = await client.topic.findMany({
          where: {
            slug: { in: [`${c.namespace}-basics`, `${c.namespace}-materials`] },
          },
        });
        c.topics.push(...topics.map((t) => t.id));
        assert.equal(topics.length, 2);
        assert(
          topics.every((t) => t.status === 'DRAFT' && t.publishedAt === null),
        );
        await client.topic.update({
          where: { id: topics[0].id },
          data: {
            title: 'Editor preserved title',
            description: 'Editor preserved description',
          },
        });
        const associations = await client.topicVocabulary.findMany({
          where: { topicId: { in: c.topics } },
        });
        const second = await seedContent(client, c.namespace);
        assert.equal(second.created, 0);
        assert.equal(
          (
            await client.topic.findUniqueOrThrow({
              where: { id: topics[0].id },
            })
          ).title,
          'Editor preserved title',
        );
        assert.deepEqual(
          await client.topicVocabulary.findMany({
            where: { topicId: { in: c.topics } },
          }),
          associations,
        );
        for (const topic of topics)
          assert.equal((await c.get('topics/' + topic.slug)).status, 404);
        const list = await c.get(`topics?search=${c.namespace}`);
        assert.deepEqual((list.body as Page<TopicData>).data, []);
      } finally {
        // Only new IDs discovered for this seed run are owned by this fixture.
        const afterEntry = await client.vocabularyEntry.findUnique({
          where: { normalizedHeadword: 'light' },
          include: { senses: true },
        });
        if (afterEntry) {
          if (!beforeEntry) c.entries.push(afterEntry.id);
          c.senses.push(
            ...afterEntry.senses
              .filter((s) => !beforeEntry?.senses.some((b) => b.id === s.id))
              .map((s) => s.id),
          );
        }
        const ownedTopics = await client.topic.findMany({
          where: {
            slug: { in: [`${c.namespace}-basics`, `${c.namespace}-materials`] },
          },
        });
        c.topics.push(...ownedTopics.map((t) => t.id));
      }
    }));
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adminFixture, type EntityBody } from './support/admin-fixture';
import { AdminService } from '../src/admin/admin.service';

const entity = (body: unknown) => (body as EntityBody).data;
const codes = (body: unknown) =>
  (body as EntityBody).error?.details.flatMap((e) => e.codes) ?? [];
void describe('ADMIN content management with real persistence', () => {
  void it('rolls back the business write if its audit actor cannot be persisted', () =>
    adminFixture(async (c) => {
      const slug = `${c.namespace}-rollback`;
      try {
        await assert.rejects(
          c.app.get(AdminService).createTopic('nonexistent-actor', {
            slug,
            title: 'Atomic audit fixture',
            description: 'Fixture only',
            cefrLevel: 'A1',
          }),
          { code: 'P2003' },
        );
        assert.equal(
          await c.service.client.topic.findUnique({ where: { slug } }),
          null,
        );
      } finally {
        const remaining = await c.service.client.topic.findUnique({
          where: { slug },
          select: { id: true },
        });
        if (remaining) c.owned.topics.push(remaining.id);
      }
    }));
  void it('reruns every relation check on legacy/corrupt draft associations and an optional cover', () =>
    adminFixture(async (c) => {
      const f = await c.publishable('quality');
      const client = c.service.client;
      const fail = async (code: string) => {
        const before = await client.auditLog.count({
          where: { actorId: c.owned.users[0] },
        });
        const r = await c.call(
          'post',
          `admin/topics/${f.topic.id}/publish`,
          {},
        );
        assert.equal(r.status, 400);
        assert(codes(r.body).includes(code));
        assert.equal(
          (await client.topic.findUniqueOrThrow({ where: { id: f.topic.id } }))
            .status,
          'DRAFT',
        );
        assert.equal(
          await client.auditLog.count({ where: { actorId: c.owned.users[0] } }),
          before,
        );
      };
      const cover = await c.createMedia('IMAGE', false);
      assert.equal(
        (
          await c.call('patch', `admin/topics/${f.topic.id}`, {
            coverMediaId: cover.id,
          })
        ).status,
        200,
      );
      await fail('reviewRequired');
      assert.equal(
        (
          await c.call('patch', `admin/topics/${f.topic.id}`, {
            coverMediaId: null,
          })
        ).status,
        200,
      );
      await client.vocabularySense.update({
        where: { id: f.senseIds[0] },
        data: { cefrLevel: 'B1' },
      });
      await fail('levelMismatch');
      await client.vocabularySense.update({
        where: { id: f.senseIds[0] },
        data: { cefrLevel: 'A1' },
      });
      assert.equal(
        (
          await c.call(
            'post',
            `admin/vocabulary-senses/${f.senseIds[0]}/archive`,
            {},
          )
        ).status,
        200,
      );
      await fail('archivedContent');
      assert.equal(
        (
          await c.call('patch', `admin/vocabulary-senses/${f.senseIds[0]}`, {
            meaningVi: 'Nghĩa minh họa đã sửa',
          })
        ).status,
        200,
      );
      await client.vocabularySense.update({
        where: { id: f.senseIds[0] },
        data: { meaningVi: ' ' },
      });
      await fail('meaningRequired');
      await client.vocabularySense.update({
        where: { id: f.senseIds[0] },
        data: { meaningVi: 'Nghĩa minh họa đã sửa' },
      });
      await client.vocabularyEntry.update({
        where: { id: f.entryIds[0] },
        data: { headword: ' ' },
      });
      await fail('headwordRequired');
      await client.vocabularyEntry.update({
        where: { id: f.entryIds[0] },
        data: { headword: `${c.namespace} restored` },
      });
      assert.equal(
        (
          await c.call(
            'post',
            `admin/vocabulary-entries/${f.entryIds[0]}/archive`,
            {},
          )
        ).status,
        200,
      );
      await fail('archivedContent');
    }));
  void it('enforces real anonymous/learner/teacher roles and active identity without accepting claimed admin role', () =>
    adminFixture(async (c) => {
      for (const [method, path, body] of [
        ['get', 'admin/topics', undefined],
        ['post', 'admin/topics', {}],
        ['patch', 'admin/vocabulary-entries/missing', {}],
        ['post', 'admin/media-assets/missing/approve', {}],
        ['post', 'admin/topics/missing/publish', {}],
      ] as const) {
        assert.equal(
          (await c.call(method, path, body, 'ANONYMOUS')).status,
          401,
        );
        for (const role of ['STUDENT', 'TEACHER'])
          assert.equal((await c.call(method, path, body, role)).status, 403);
      }
      assert.equal((await c.call('get', 'admin/topics')).status, 200);
      await c.service.client.user.update({
        where: { id: c.owned.users[0] },
        data: { status: 'INACTIVE' },
      });
      assert.equal((await c.call('get', 'admin/topics')).status, 401);
      assert.equal(
        await c.service.client.auditLog.count({
          where: { actorId: { in: c.owned.users } },
        }),
        0,
      );
    }));
  void it('creates/edits drafts, normalizes slug, bounds filters/search/order and rolls back duplicate mutations/audits', () =>
    adminFixture(async (c) => {
      const before = await c.service.client.auditLog.count({
        where: { actorId: c.owned.users[0] },
      });
      const first = await c.createTopic('alpha');
      const second = await c.createTopic('beta');
      await c.createTopic('other', 'B1');
      assert.equal(first.status, 'DRAFT');
      assert.equal(first.publishedAt, null);
      let r = await c.call('patch', `admin/topics/${first.id}`, {
        title: `${c.namespace} Changed`,
        description: 'literal %_ back\\slash',
        displayOrder: 2,
      });
      assert.equal(r.status, 200);
      r = await c.call('patch', `admin/topics/${second.id}`, {
        displayOrder: 1,
      });
      assert.equal(r.status, 200);
      r = await c.call(
        'get',
        `admin/topics?level=A1&status=DRAFT&search=${c.namespace}&limit=1`,
      );
      assert.equal(r.status, 200);
      const page = r.body as {
        data: { id: string; vocabularyCount: number }[];
        meta: { total: number; totalPages: number };
      };
      assert.equal(page.meta.total, 2);
      assert.equal(page.meta.totalPages, 2);
      assert.equal(page.data[0].id, second.id);
      assert.equal(page.data[0].vocabularyCount, 0);
      r = await c.call(
        'get',
        'admin/topics?search=' + encodeURIComponent('%_'),
      );
      assert(
        (r.body as { data: { id: string }[] }).data.some(
          (t) => t.id === first.id,
        ),
      );
      r = await c.call(
        'get',
        'admin/topics?search=' + encodeURIComponent("' OR 1=1 --"),
      );
      assert.equal((r.body as { meta: { total: number } }).meta.total, 0);
      const auditBefore = await c.service.client.auditLog.count({
        where: { actorId: c.owned.users[0] },
      });
      r = await c.call('post', 'admin/topics', {
        slug: first.slug,
        title: 'Duplicate',
        description: 'Duplicate',
        cefrLevel: 'A1',
      });
      assert.equal(r.status, 409);
      assert.equal((r.body as EntityBody).error?.code, 'CONFLICT');
      assert(!JSON.stringify(r.body).includes('Prisma'));
      r = await c.call('patch', `admin/topics/${first.id}`, {
        status: 'PUBLISHED',
      });
      assert.equal(r.status, 400);
      assert.equal(
        await c.service.client.auditLog.count({
          where: { actorId: c.owned.users[0] },
        }),
        auditBefore,
      );
      assert.equal(auditBefore - before, 5);
      const detail = await c.call('get', `admin/topics/${first.id}`);
      assert.equal(detail.status, 200);
      assert.equal(entity(detail.body).title, `${c.namespace} Changed`);
    }));
  void it('validates exact association ownership, levels, duplicates, order and archive without deleting senses', () =>
    adminFixture(async (c) => {
      const a = await c.createTopic('a'),
        b = await c.createTopic('b');
      const entry = await c.createEntry('word');
      const sense = await c.createSense(entry.id);
      const higher = await c.createSense(entry.id, 'B1');
      let r = await c.call('post', `admin/topics/${a.id}/vocabulary`, {
        vocabularySenseId: 'nonexistent',
        displayOrder: 0,
      });
      assert.equal(r.status, 404);
      r = await c.call('post', `admin/topics/${a.id}/vocabulary`, {
        vocabularySenseId: higher.id,
        displayOrder: 0,
      });
      assert.equal(r.status, 400);
      assert(codes(r.body).includes('levelMismatch'));
      r = await c.call('post', `admin/topics/${a.id}/vocabulary`, {
        vocabularySenseId: sense.id,
        displayOrder: 0,
      });
      assert.equal(r.status, 201);
      r = await c.call('post', `admin/topics/${a.id}/vocabulary`, {
        vocabularySenseId: sense.id,
        displayOrder: 1,
      });
      assert.equal(r.status, 409);
      for (const method of ['patch', 'delete'] as const) {
        r = await c.call(
          method,
          `admin/topics/${b.id}/vocabulary/${sense.id}`,
          method === 'patch' ? { note: 'forged membership' } : undefined,
        );
        assert.equal(r.status, 404);
      }
      r = await c.call('patch', `admin/topics/${a.id}/vocabulary/${sense.id}`, {
        displayOrder: 3,
        note: 'Editor context',
      });
      assert.equal(r.status, 200);
      r = await c.call('patch', `admin/topics/${a.id}`, { cefrLevel: 'B1' });
      assert.equal(r.status, 400);
      r = await c.call('patch', `admin/vocabulary-senses/${sense.id}`, {
        cefrLevel: 'B1',
      });
      assert.equal(r.status, 400);
      r = await c.call('get', `admin/vocabulary-entries?search=${c.namespace}`);
      assert.equal(r.status, 200);
      assert.equal((r.body as { data: unknown[] }).data.length, 1);
      r = await c.call('get', `admin/vocabulary-entries/${entry.id}`);
      assert.equal((entity(r.body).senses as unknown[]).length, 2);
      r = await c.call('delete', `admin/topics/${a.id}/vocabulary/${sense.id}`);
      assert.equal(r.status, 204);
      assert(
        await c.service.client.vocabularySense.findUnique({
          where: { id: sense.id },
        }),
      );
      r = await c.call(
        'post',
        `admin/vocabulary-senses/${sense.id}/archive`,
        {},
      );
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).status, 'ARCHIVED');
      r = await c.call('post', `admin/topics/${a.id}/vocabulary`, {
        vocabularySenseId: sense.id,
        displayOrder: 0,
      });
      assert.equal(r.status, 400);
      r = await c.call('post', `admin/topics/${a.id}/archive`, {});
      assert.equal(r.status, 200);
      assert(await c.service.client.topic.findUnique({ where: { id: a.id } }));
    }));
  void it('keeps media unapproved, validates explicit review, requires reject/re-review, and stores no audit request bodies', () =>
    adminFixture(async (c) => {
      let r = await c.call('post', 'admin/media-assets', {
        type: 'IMAGE',
        publicUrl: 'https://media.example.test/asset?token=private',
      });
      assert.equal(r.status, 400);
      r = await c.call('post', 'admin/media-assets', {
        type: 'IMAGE',
        publicUrl: 'https://media.example.test/incomplete.png',
      });
      assert.equal(r.status, 201);
      const id = entity(r.body).id;
      assert.equal(entity(r.body).status, 'DRAFT');
      assert.equal(entity(r.body).reviewedAt, null);
      const before = await c.service.client.auditLog.count({
        where: { actorId: c.owned.users[0] },
      });
      r = await c.call('post', `admin/media-assets/${id}/approve`, {});
      assert.equal(r.status, 400);
      assert(codes(r.body).includes('metadataRequired'));
      assert(codes(r.body).includes('altTextRequired'));
      assert.equal(
        await c.service.client.auditLog.count({
          where: { actorId: c.owned.users[0] },
        }),
        before,
      );
      r = await c.call('post', `admin/media-assets/${id}/reject`, {
        reason: ' ',
      });
      assert.equal(r.status, 400);
      r = await c.call('post', `admin/media-assets/${id}/reject`, {
        reason: 'Internal review note, fixture only',
      });
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).status, 'ARCHIVED');
      r = await c.call('post', `admin/media-assets/${id}/approve`, {});
      assert.equal(r.status, 409);
      r = await c.call('patch', `admin/media-assets/${id}`, {
        mimeType: 'image/png',
        altText: 'A synthetic object',
        source: 'Synthetic fixture',
        attribution: 'Test author',
        license: 'Test-only assertion',
      });
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).reviewedById, null);
      assert.equal(entity(r.body).rejectionReason, null);
      r = await c.call('post', `admin/media-assets/${id}/approve`, {});
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).reviewedById, c.owned.users[0]);
      assert(entity(r.body).reviewedAt);
      r = await c.call('patch', `admin/media-assets/${id}`, {
        altText: 'Silent approved edit',
      });
      assert.equal(r.status, 409);
      r = await c.call(
        'get',
        'admin/media-assets?type=IMAGE&status=APPROVED&limit=50',
      );
      assert.equal(r.status, 200);
      assert(
        (r.body as { data: { id: string }[] }).data.some((m) => m.id === id),
      );
      const logs = await c.service.client.auditLog.findMany({
        where: { actorId: c.owned.users[0] },
      });
      assert(!JSON.stringify(logs).includes('Internal review note'));
      assert(!JSON.stringify(logs).includes('Test author'));
      assert(logs.every((a) => a.actorId === c.owned.users[0]));
    }));
  void it('reports publication failures and makes no status/timestamp/audit change', () =>
    adminFixture(async (c) => {
      const topic = await c.createTopic('incomplete');
      let r = await c.call('post', `admin/topics/${topic.id}/publish`, {});
      assert.equal(r.status, 400);
      assert(codes(r.body).includes('minimumFiveSenses'));
      for (let i = 0; i < 5; i++) {
        const entry = await c.createEntry('incomplete' + i),
          sense = await c.createSense(entry.id);
        assert.equal(
          (
            await c.call('post', `admin/topics/${topic.id}/vocabulary`, {
              vocabularySenseId: sense.id,
              displayOrder: i,
            })
          ).status,
          201,
        );
      }
      const before = await c.service.client.auditLog.count({
        where: { actorId: c.owned.users[0] },
      });
      r = await c.call('post', `admin/topics/${topic.id}/publish`, {});
      assert.equal(r.status, 400);
      assert(codes(r.body).includes('mediaRequired'));
      const stored = await c.service.client.topic.findUniqueOrThrow({
        where: { id: topic.id },
      });
      assert.equal(stored.status, 'DRAFT');
      assert.equal(stored.publishedAt, null);
      assert.equal(
        await c.service.client.auditLog.count({
          where: { actorId: c.owned.users[0] },
        }),
        before,
      );
      assert.equal(
        (await c.call('get', `topics/${topic.slug}`, undefined, 'ANONYMOUS'))
          .status,
        404,
      );
    }));
  void it('publishes atomically, blocks every published dependency edit, hides on unpublish and reruns the gate on republish', () =>
    adminFixture(async (c) => {
      const f = await c.publishable();
      const { topic } = f;
      assert.equal(
        (await c.call('get', `topics/${topic.slug}`, undefined, 'ANONYMOUS'))
          .status,
        404,
      );
      let r = await c.call('post', `admin/topics/${topic.id}/publish`, {});
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).status, 'PUBLISHED');
      assert(entity(r.body).publishedAt);
      const publicationTime = entity(r.body).publishedAt;
      for (const path of [
        `topics/${topic.slug}`,
        `topics/${topic.slug}/vocabulary-preview`,
        `topics?level=A1&search=${c.namespace}`,
      ])
        assert.equal(
          (await c.call('get', path, undefined, 'ANONYMOUS')).status,
          200,
        );
      const preview = await c.call(
        'get',
        `topics/${topic.slug}/vocabulary-preview`,
        undefined,
        'ANONYMOUS',
      );
      assert.equal((preview.body as { data: unknown[] }).data.length, 5);
      assert(
        !JSON.stringify(preview.body).match(
          /reviewedBy|rejectionReason|storageKey|audit/,
        ),
      );
      const before = await c.service.client.auditLog.count({
        where: { actorId: c.owned.users[0] },
      });
      for (const [method, path, body] of [
        ['patch', `admin/topics/${topic.id}`, { title: 'Silent edit' }],
        ['patch', `admin/topics/${topic.id}`, { cefrLevel: 'B1' }],
        [
          'post',
          `admin/topics/${topic.id}/vocabulary`,
          { vocabularySenseId: f.senseIds[0], displayOrder: 9 },
        ],
        [
          'patch',
          `admin/topics/${topic.id}/vocabulary/${f.senseIds[0]}`,
          { displayOrder: 9 },
        ],
        [
          'delete',
          `admin/topics/${topic.id}/vocabulary/${f.senseIds[0]}`,
          undefined,
        ],
        [
          'patch',
          `admin/vocabulary-entries/${f.entryIds[0]}`,
          { headword: 'Silent entry edit' },
        ],
        ['post', `admin/vocabulary-entries/${f.entryIds[0]}/archive`, {}],
        [
          'patch',
          `admin/vocabulary-senses/${f.senseIds[0]}`,
          { meaningVi: 'Sửa không được phép' },
        ],
        ['post', `admin/vocabulary-senses/${f.senseIds[0]}/archive`, {}],
        [
          'patch',
          `admin/media-assets/${f.imageIds[0]}`,
          { altText: 'Silent image edit' },
        ],
        [
          'post',
          `admin/media-assets/${f.imageIds[0]}/reject`,
          { reason: 'Revocation' },
        ],
        [
          'post',
          `admin/media-assets/${f.audioIds[0]}/reject`,
          { reason: 'Revocation' },
        ],
        ['post', `admin/topics/${topic.id}/archive`, {}],
      ] as const) {
        r = await c.call(method, path, body);
        assert.equal(r.status, 409);
        assert(
          codes(r.body).some((code) =>
            ['draftRequired', 'unpublishRequired'].includes(code),
          ),
        );
      }
      assert.equal(
        await c.service.client.auditLog.count({
          where: { actorId: c.owned.users[0] },
        }),
        before,
      );
      r = await c.call('post', `admin/topics/${topic.id}/unpublish`, {});
      assert.equal(r.status, 200);
      assert.equal(entity(r.body).publishedAt, null);
      for (const path of [
        `topics/${topic.slug}`,
        `topics/${topic.slug}/vocabulary-preview`,
      ])
        assert.equal(
          (await c.call('get', path, undefined, 'ANONYMOUS')).status,
          404,
        );
      const hidden = await c.call(
        'get',
        `topics?level=A1&search=${c.namespace}`,
        undefined,
        'ANONYMOUS',
      );
      assert.equal((hidden.body as { meta: { total: number } }).meta.total, 0);
      r = await c.call('post', `admin/media-assets/${f.imageIds[0]}/reject`, {
        reason: 'Test-only rejection',
      });
      assert.equal(r.status, 200);
      r = await c.call('post', `admin/topics/${topic.id}/publish`, {});
      assert.equal(r.status, 400);
      assert(codes(r.body).includes('reviewRequired'));
      assert.equal(
        (
          await c.call('patch', `admin/media-assets/${f.imageIds[0]}`, {
            altText: 'Reviewed synthetic object',
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await c.call(
            'post',
            `admin/media-assets/${f.imageIds[0]}/approve`,
            {},
          )
        ).status,
        200,
      );
      r = await c.call('post', `admin/topics/${topic.id}/publish`, {});
      assert.equal(r.status, 200);
      assert.notEqual(entity(r.body).publishedAt, publicationTime);
      assert.equal(
        (await c.call('post', `admin/topics/${topic.id}/unpublish`, {})).status,
        200,
      );
      assert.equal(
        (await c.call('post', `admin/topics/${topic.id}/archive`, {})).status,
        200,
      );
      assert.equal(
        await c.service.client.topicVocabulary.count({
          where: { topicId: topic.id },
        }),
        5,
      );
      assert.equal(
        await c.service.client.vocabularySense.count({
          where: { id: { in: f.senseIds } },
        }),
        5,
      );
      const log = await c.service.client.auditLog.findMany({
        where: { actorId: c.owned.users[0], targetId: topic.id },
        orderBy: { createdAt: 'asc' },
      });
      assert.equal(
        log.filter((a) => a.action === 'content.topic.publish').length,
        2,
      );
      assert(log.every((a) => a.actorId === c.owned.users[0]));
    }));
  void it('protects shared entry/sense/cover/audio until all published topics are unpublished', () =>
    adminFixture(async (c) => {
      const f = await c.publishable('shared');
      const second = await c.createTopic('second');
      for (const [i, id] of f.senseIds.entries())
        assert.equal(
          (
            await c.call('post', `admin/topics/${second.id}/vocabulary`, {
              vocabularySenseId: id,
              displayOrder: i,
            })
          ).status,
          201,
        );
      for (const id of [f.topic.id, second.id]) {
        assert.equal(
          (
            await c.call('patch', `admin/topics/${id}`, {
              coverMediaId: f.imageIds[0],
            })
          ).status,
          200,
        );
        assert.equal(
          (await c.call('post', `admin/topics/${id}/publish`, {})).status,
          200,
        );
      }
      assert.equal(
        (await c.call('post', `admin/topics/${f.topic.id}/unpublish`, {}))
          .status,
        200,
      );
      const blocked = await c.call(
        'post',
        `admin/media-assets/${f.imageIds[0]}/reject`,
        { reason: 'Re-review' },
      );
      assert.equal(blocked.status, 409);
      assert(
        (blocked.body as EntityBody).error?.details.some((d) =>
          d.messages.some((m) => m.includes(second.id)),
        ),
      );
      assert.equal(
        (
          await c.call('patch', `admin/vocabulary-entries/${f.entryIds[0]}`, {
            ipa: '/test/',
          })
        ).status,
        409,
      );
      assert.equal(
        (await c.call('post', `admin/topics/${second.id}/unpublish`, {}))
          .status,
        200,
      );
      assert.equal(
        (
          await c.call('patch', `admin/vocabulary-entries/${f.entryIds[0]}`, {
            ipa: '/test/',
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await c.call('patch', `admin/vocabulary-senses/${f.senseIds[0]}`, {
            exampleSentence: 'A test example.',
          })
        ).status,
        200,
      );
    }));
  void it('serializes publication against dependency revocation and maintains the quality invariant', () =>
    adminFixture(async (c) => {
      const f = await c.publishable('concurrent');
      const [published, rejected] = await Promise.all([
        c.call('post', `admin/topics/${f.topic.id}/publish`, {}),
        c.call('post', `admin/media-assets/${f.imageIds[0]}/reject`, {
          reason: 'Concurrent fixture review',
        }),
      ]);
      assert([200, 400, 409].includes(published.status));
      assert([200, 409].includes(rejected.status));
      const topic = await c.service.client.topic.findUniqueOrThrow({
        where: { id: f.topic.id },
      });
      const image = await c.service.client.mediaAsset.findUniqueOrThrow({
        where: { id: f.imageIds[0] },
      });
      assert(!(topic.status === 'PUBLISHED' && image.status !== 'APPROVED'));
      const audit = await c.service.client.auditLog.count({
        where: {
          actorId: c.owned.users[0],
          action: 'content.topic.publish',
          targetId: f.topic.id,
        },
      });
      assert.equal(audit, published.status === 200 ? 1 : 0);
    }));
});

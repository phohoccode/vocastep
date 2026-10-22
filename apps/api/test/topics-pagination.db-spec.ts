import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adminFixture } from './support/admin-fixture';
import type { Topic } from '../src/generated/prisma/client';

interface TopicPage {
  success: true;
  message: string;
  data: (Topic & { vocabularyCount: number })[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

void describe('05F-A admin topic pagination through real Nest/Prisma', () => {
  void it('returns 0/1/50/51 records with bounded pages, stable ties, complete statuses and server filters', () =>
    adminFixture(async (f) => {
      const list = async (query = ''): Promise<TopicPage> => {
        const response = await f.call(
          'get',
          `admin/topics?search=${f.namespace}${query ? '&' + query : ''}`,
        );
        assert.equal(response.status, 200);
        const body = response.body as TopicPage;
        assert.equal(body.success, true);
        assert.equal(typeof body.message, 'string');
        assert(Array.isArray(body.data));
        assert(body.data.length <= body.meta.limit);
        return body;
      };
      assert.deepEqual((await list()).meta, {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
      assert.deepEqual((await list()).data, []);

      // Exact-ID fixtures only, including editorial states without invoking publication.
      // Equal displayOrder/title exercises the repository's unique ID tiebreaker.
      const insert = async (start: number, end: number) => {
        const data = Array.from({ length: end - start }, (_, index) => {
          const position = start + index;
          const id = `${f.namespace}-${String(position).padStart(3, '0')}`;
          f.owned.topics.push(id);
          return {
            id,
            slug: id,
            title: `${f.namespace} ${position === 50 ? 'zlast' : 'tied'}`,
            description:
              position === 50
                ? 'last-page-needle %_ literal'
                : 'Isolated pagination fixture',
            displayOrder: 0,
            cefrLevel: position === 50 ? ('B1' as const) : ('A1' as const),
            status:
              position === 0
                ? ('PUBLISHED' as const)
                : position === 1
                  ? ('ARCHIVED' as const)
                  : ('DRAFT' as const),
          };
        });
        await f.service.client.topic.createMany({ data });
      };
      await insert(0, 1);
      const single = await list('limit=1');
      assert.equal(single.data.length, 1);
      assert.deepEqual(single.meta, {
        page: 1,
        limit: 1,
        total: 1,
        totalPages: 1,
      });
      await insert(1, 50);
      const exact = await list('limit=50');
      assert.equal(exact.data.length, 50);
      assert.deepEqual(exact.meta, {
        page: 1,
        limit: 50,
        total: 50,
        totalPages: 1,
      });
      await insert(50, 51);
      const first = await list('limit=50');
      const second = await list('page=2&limit=50');
      const beyond = await list('page=3&limit=50');
      assert.deepEqual(first.meta, {
        page: 1,
        limit: 50,
        total: 51,
        totalPages: 2,
      });
      assert.deepEqual(second.meta, {
        page: 2,
        limit: 50,
        total: 51,
        totalPages: 2,
      });
      assert.deepEqual(beyond.meta, {
        page: 3,
        limit: 50,
        total: 51,
        totalPages: 2,
      });
      assert.deepEqual(beyond.data, []);
      const records = [...first.data, ...second.data];
      assert.deepEqual(
        records.map((t) => t.id),
        f.owned.topics,
      );
      assert.equal(new Set(records.map((t) => t.id)).size, 51);
      assert.deepEqual((await list('limit=50')).data, first.data);
      assert(records.every((t) => t.vocabularyCount === 0));
      assert.deepEqual(
        new Set(records.map((t) => t.status)),
        new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
      );

      const defaults = await list();
      assert.equal(defaults.data.length, 20);
      assert.deepEqual(defaults.meta, {
        page: 1,
        limit: 20,
        total: 51,
        totalPages: 3,
      });
      const drafts = await list('status=DRAFT&limit=50');
      assert.equal(drafts.meta.total, 49);
      assert(drafts.data.every((t) => t.status === 'DRAFT'));
      const filtered = await list('level=B1&status=DRAFT&limit=1');
      assert.equal(filtered.meta.total, 1);
      assert.equal(filtered.data[0].id, f.owned.topics[50]);
      // A description match beyond the unfiltered first page must still be found.
      for (const search of ['last-page-needle', '%_']) {
        const response = await f.call(
          'get',
          `admin/topics?search=${encodeURIComponent(search)}&limit=1`,
        );
        assert.equal(response.status, 200);
        const body = response.body as TopicPage;
        assert.equal(body.meta.total, 1);
        assert.equal(body.data[0].id, f.owned.topics[50]);
      }
      const noMatch = await list('level=C2&limit=50');
      assert.equal(noMatch.meta.total, 0);
      assert.deepEqual(noMatch.data, []);
    }));
});

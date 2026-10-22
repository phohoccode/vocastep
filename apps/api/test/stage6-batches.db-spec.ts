import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import { ImportService } from '../src/content-import/import.service';
import { ImportRepository } from '../src/content-import/import.repository';
import type { PreviewImportDto } from '../src/content-import/import.dto';
import type { batchSummary } from '../src/batches/batch.service';
import type { ErrorResponse } from '../src/common/http/api-response';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type Summary = ReturnType<typeof batchSummary>;
interface Page {
  data: Summary[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
const payload = (f: Fixture): PreviewImportDto => ({
  schemaVersion: 1,
  duplicatePolicy: 'REVIEW',
  sourceDeclaration: { kind: 'SELF_AUTHORED', provider: f.namespace },
  target: {
    newTopic: {
      slug: f.namespace + '-batch',
      title: 'Stage6 test',
      description: 'Isolated test',
      cefrLevel: 'A1',
    },
  },
  input: {
    format: 'JSON',
    rows: [
      {
        headword: f.namespace + ' word',
        meaningVi: 'tự soạn',
        cefrLevel: 'A1',
      },
    ],
  },
});
const list = async (f: Fixture, query = '') => {
  const r = await f.call('get', 'admin/batches' + (query ? '?' + query : ''));
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'no-store, private');
  return r.body as Page;
};
const detail = async (f: Fixture, type: string, id: string) => {
  const r = await f.call('get', `admin/batches/${type}/${id}`);
  assert.equal(r.status, 200);
  return (r.body as { data: Summary }).data;
};

void describe('Stage6 dashboard and readiness through actual Nest/Prisma/MariaDB', () => {
  void it('paginates 0/1/50/51/101 owner ledgers, stable ties, type/status/date/literal search and foreign404 without provider calls', () =>
    adminFixture(async (f) => {
      assert.deepEqual((await list(f)).meta, {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
      const createdAt = new Date('2026-10-01T00:00:00Z');
      const ids: string[] = [];
      const insert = async (start: number, end: number) => {
        const data = Array.from({ length: end - start }, (_, index) => {
          const n = start + index,
            id = `${f.namespace}-${String(n).padStart(3, '0')}`;
          ids.push(id);
          return {
            id,
            ownerId: f.owned.users[0],
            createKey: randomUUID(),
            inputHash: 'a'.repeat(64),
            previewHash: 'b'.repeat(64),
            status: 'PREVIEW_READY' as const,
            target: {},
            sourceDeclaration: {
              provider: n === 100 ? f.namespace + ' %_last' : f.namespace,
            },
            createResponse: {},
            createdAt,
            updatedAt: createdAt,
          };
        });
        await f.service.client.contentImportBatch.createMany({ data });
      };
      await insert(0, 1);
      assert.equal((await list(f, 'limit=1')).data.length, 1);
      await insert(1, 50);
      assert.deepEqual((await list(f, 'limit=50')).meta, {
        page: 1,
        limit: 50,
        total: 50,
        totalPages: 1,
      });
      await insert(50, 51);
      assert.deepEqual((await list(f, 'limit=50')).meta, {
        page: 1,
        limit: 50,
        total: 51,
        totalPages: 2,
      });
      await insert(51, 101);
      const pages = await Promise.all(
        [1, 2, 3].map((page) => list(f, `limit=50&page=${page}`)),
      );
      const all = pages.flatMap((p) => p.data);
      assert.deepEqual(
        pages.map((p) => p.data.length),
        [50, 50, 1],
      );
      assert.deepEqual(
        all.map((r) => r.id),
        ids,
      );
      assert.equal(new Set(all.map((r) => r.id)).size, 101);
      assert.deepEqual((await list(f, 'page=4&limit=50')).data, []);
      assert.equal((await list(f, 'search=%25_')).data[0].id, ids[100]);
      assert.equal((await list(f, 'search=%27%20OR%201%3D1')).meta.total, 0);
      assert.equal((await list(f, 'status=FAILED')).meta.total, 0);
      assert.equal(
        (await list(f, 'from=2026-10-01T00:00:00Z&to=2026-10-02T00:00:00Z'))
          .meta.total,
        101,
      );
      assert.equal((await list(f, 'to=2026-10-01T00:00:00Z')).meta.total, 0);
      await f.service.client.contentImportBatch.update({
        where: { id: ids[100] },
        data: { updatedAt: new Date('2026-10-02T00:00:00Z') },
      });
      assert.equal(
        (await list(f, 'sort=updatedAt&order=desc')).data[0].id,
        ids[100],
      );
      const foreign = await f.service.client.contentImportBatch.create({
        data: {
          ownerId: f.owned.users[1],
          createKey: randomUUID(),
          inputHash: 'a'.repeat(64),
          previewHash: 'b'.repeat(64),
          status: 'FAILED',
          target: {},
          sourceDeclaration: {},
          createResponse: {},
        },
      });
      assert.equal(
        (await f.call('get', `admin/batches/IMPORT/${foreign.id}`)).status,
        404,
      );
      assert.equal((await list(f)).meta.total, 101);
      const topic = await f.createTopic(),
        entry = await f.createEntry('queue');
      const suggestion = await f.service.client.enrichmentSuggestion.create({
        data: {
          ownerId: f.owned.users[0],
          topicId: topic.id,
          entryId: entry.id,
          provider: 'MANUAL',
          requestKey: randomUUID(),
          requestHash: 'a'.repeat(64),
          targetHash: 'b'.repeat(64),
          status: 'CANDIDATES_AVAILABLE',
          expiresAt: new Date(Date.now() + 60000),
          candidates: [],
        },
      });
      const media = await f.service.client.mediaEnrichmentOperation.create({
        data: {
          ownerId: f.owned.users[0],
          requestKey: randomUUID(),
          inputHash: 'c'.repeat(64),
          kind: 'TTS',
          input: {
            entryId: entry.id,
            secretNotForDashboard: 'private-fixture-input',
          },
          uploadRequest: randomUUID(),
          expiresAt: new Date(0),
        },
      });
      assert.equal((await list(f)).meta.total, 103);
      const queue = await list(
        f,
        'type=ENRICHMENT&status=CANDIDATES_AVAILABLE',
      );
      assert.equal(queue.meta.total, 1);
      assert.equal(queue.data[0].id, suggestion.id);
      assert.equal(queue.data[0].counts.pending, 1);
      const unknown = await detail(f, 'MEDIA', media.id);
      assert.equal(unknown.status, 'UNKNOWN');
      assert.equal(unknown.entryId, entry.id);
      assert.equal(unknown.recovery, 'FINALIZE_EXISTING_BYTES_ONLY');
      assert(!JSON.stringify(unknown).includes('private-fixture-input'));
      assert(!JSON.stringify(unknown).includes('requestKey'));
      // List/get cannot mutate either operation or suggestion while provider features are disabled.
      assert.equal(
        (
          await f.service.client.mediaEnrichmentOperation.findUniqueOrThrow({
            where: { id: media.id },
          })
        ).status,
        'RUNNING',
      );
      assert.equal(
        (
          await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
            where: { id: suggestion.id },
          })
        ).revision,
        1,
      );
      assert.equal((await list(f, 'type=MEDIA&status=UNKNOWN')).meta.total, 1);
      for (const role of ['STUDENT', 'TEACHER'])
        assert.equal(
          (await f.call('get', 'admin/batches', undefined, role)).status,
          403,
        );
      assert.equal(
        (await f.call('get', 'admin/batches', undefined, 'ANONYMOUS')).status,
        401,
      );
    }));

  void it('derives non-overlapping outcome totals, overlapping warning counts and paged row diagnostics from current rows', () =>
    adminFixture(async (f) => {
      const service = new ImportService(new ImportRepository(f.service));
      const saved = (await service.create(
        f.owned.users[0],
        randomUUID(),
        payload(f),
      )) as { batchId: string };
      const batchId = saved.batchId;
      const statuses = [
        'COMMITTED_DRAFT',
        'REUSED',
        'SKIPPED',
        'FAILED',
        'INVALID',
        'READY',
      ] as const;
      await f.service.client.contentImportRow.deleteMany({
        where: { batchId },
      });
      await f.service.client.contentImportRow.createMany({
        data: statuses.map((status, index) => ({
          id: `${f.namespace}-row-${index}`,
          batchId,
          clientRowId: 'source-' + index,
          rowNumber: index + 2,
          candidate: {},
          diagnostics: [
            {
              field: 'meaningVi',
              code:
                status === 'FAILED' ? 'DATABASE_UNAVAILABLE' : 'REVIEW_NOTE',
              message: 'Safe fixture diagnostic',
              severity: index < 2 ? 'WARNING' : 'ERROR',
              stage: status === 'FAILED' ? 'COMMIT' : 'VALIDATE',
              retryable: status === 'FAILED',
            },
          ],
          status,
          attempts: status === 'FAILED' ? 1 : 0,
          retryable: status === 'FAILED',
        })),
      });
      await f.service.client.contentImportBatch.update({
        where: { id: batchId },
        data: { status: 'PARTIAL_FAILED' },
      });
      const before = await detail(f, 'IMPORT', batchId);
      assert.deepEqual(before.counts, {
        total: 6,
        succeeded: 2,
        failed: 2,
        skipped: 1,
        warnings: 2,
        retryable: 1,
        processed: 5,
        pending: 1,
      });
      assert.equal(before.commands[0].action, 'RETRY_FAILED');
      const rows = await f.call(
        'get',
        `admin/content-imports/${batchId}/rows?status=FAILED&retryable=true&limit=1`,
      );
      assert.equal(rows.status, 200);
      const filtered = rows.body as {
        data: { id: string; rowNumber: number; diagnostics: unknown[] }[];
        meta: { total: number; totalPages: number };
      };
      assert.equal(filtered.meta.total, 1);
      assert.equal(filtered.data[0].rowNumber, 5);
      assert.equal(filtered.data[0].diagnostics.length, 1);
      await f.service.client.contentImportRow.update({
        where: { id: filtered.data[0].id },
        data: {
          status: 'COMMITTED_DRAFT',
          attempts: 2,
          retryable: false,
          diagnostics: [],
        },
      });
      const after = await detail(f, 'IMPORT', batchId);
      assert.equal(after.counts.total, before.counts.total);
      assert.equal(after.counts.succeeded, 3);
      assert.equal(after.counts.failed, 1);
      assert.equal(after.counts.retryable, 0);
      assert.deepEqual(after.commands, []);
      const page2 = await f.call(
        'get',
        `admin/content-imports/${batchId}/rows?page=2&limit=1`,
      );
      assert.equal(
        (page2.body as { data: { rowNumber: number }[] }).data[0].rowNumber,
        3,
      );
      // Cross the row endpoint's page-size boundary without adding a domain pipeline.
      await f.service.client.contentImportRow.createMany({
        data: Array.from({ length: 95 }, (_, index) => ({
          id: `${f.namespace}-more-${index}`,
          batchId,
          clientRowId: `source-more-${index}`,
          rowNumber: index + 8,
          candidate: {},
          diagnostics: [],
          status: 'READY' as const,
        })),
      });
      const pages = await Promise.all(
        [1, 2, 3].map((page) =>
          f.call(
            'get',
            `admin/content-imports/${batchId}/rows?page=${page}&limit=50`,
          ),
        ),
      );
      const rowsByPage = pages.map((r) => {
        assert.equal(r.status, 200);
        const body = r.body as {
          data: { id: string; rowNumber: number }[];
          meta: { total: number; totalPages: number };
        };
        assert.equal(body.meta.total, 101);
        assert.equal(body.meta.totalPages, 3);
        return body.data;
      });
      assert.deepEqual(
        rowsByPage.map((rows) => rows.length),
        [50, 50, 1],
      );
      assert.equal(new Set(rowsByPage.flat().map((r) => r.id)).size, 101);
      assert.deepEqual(
        rowsByPage.flat().map((r) => r.rowNumber),
        Array.from({ length: 101 }, (_, i) => i + 2),
      );
      assert.equal((await detail(f, 'IMPORT', batchId)).counts.total, 101);
    }));

  void it('executes strict import commit, replays a lost response/concurrent request once and remains DRAFT', () =>
    adminFixture(async (f) => {
      const service = new ImportService(new ImportRepository(f.service));
      const saved = (await service.create(
        f.owned.users[0],
        randomUUID(),
        payload(f),
      )) as { batchId: string; previewHash: string; rows: { id: string }[] };
      const key = randomUUID();
      const body = {
        expectedRevision: 1,
        previewHash: saved.previewHash,
        decisions: [
          {
            rowId: saved.rows[0].id,
            action: 'CREATE',
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
          },
        ],
      };
      const send = () =>
        request(f.app.getHttpServer())
          .post(`/api/v1/admin/batches/IMPORT/${saved.batchId}/commit`)
          .set('Origin', 'http://localhost:3000')
          .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
          .set('Idempotency-Key', key)
          .send(body);
      const concurrent = await Promise.all([send(), send()]);
      assert(concurrent.every((r) => [200, 409].includes(r.status)));
      assert(concurrent.some((r) => r.status === 200));
      const replay = await send();
      assert.equal(replay.status, 200);
      const result = (
        replay.body as { data: { status: string; topicId: string } }
      ).data;
      assert.equal(result.status, 'SUCCEEDED');
      assert.equal(
        (
          await f.service.client.contentImportRow.findUniqueOrThrow({
            where: { id: saved.rows[0].id },
          })
        ).attempts,
        1,
      );
      assert.equal(
        await f.service.client.contentImportAction.count({
          where: { batchId: saved.batchId },
        }),
        1,
      );
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: result.topicId },
          })
        ).status,
        'DRAFT',
      );
      assert.equal(
        (await detail(f, 'IMPORT', saved.batchId)).counts.succeeded,
        1,
      );
    }));

  void it('keeps published separate from learning-ready, exposes missing media/rights and never auto reviews or publishes', () =>
    adminFixture(async (f) => {
      const empty = await f.createTopic('missing');
      const first = await f.call('get', `admin/topics/${empty.id}/readiness`);
      assert.equal(first.status, 200);
      const body = first.body as {
        data: {
          canPublish: boolean;
          learningReady: boolean;
          publicationIssues: { codes: string[] }[];
        };
      };
      assert.equal(body.data.canPublish, false);
      assert.equal(body.data.learningReady, false);
      assert(
        body.data.publicationIssues.some((i) =>
          i.codes.includes('minimumFiveSenses'),
        ),
      );
      const good = await f.publishable('safe', true);
      const check = async () => {
        const r = await f.call(
          'get',
          `admin/topics/${good.topic.id}/readiness`,
        );
        assert.equal(r.status, 200);
        return (
          r.body as {
            data: {
              canPublish: boolean;
              published: boolean;
              learningReady: boolean;
              publicationIssues: unknown[];
              learningIssues: { codes: string[] }[];
              activityTypes: string[];
            };
          }
        ).data;
      };
      assert.equal((await check()).canPublish, true);
      assert.equal((await check()).learningReady, false);
      assert.equal(
        (await f.call('post', `admin/topics/${good.topic.id}/publish`, {}))
          .status,
        200,
      );
      const published = await check();
      assert.equal(published.published, true);
      assert.equal(published.learningReady, true);
      assert.equal(published.activityTypes.length, 5);
      // Simulate persisted legacy drift only in this isolated fixture; recheck must detect it.
      await f.service.client.mediaAsset.update({
        where: { id: good.imageIds[0] },
        data: { license: '' },
      });
      assert.equal((await check()).published, true);
      assert.equal((await check()).learningReady, false);
      assert((await check()).publicationIssues.length > 0);
      const draftMedia = await f.createMedia('IMAGE', false);
      const queue = await f.call(
        'get',
        'admin/media-assets?status=DRAFT&limit=50',
      );
      assert.equal(queue.status, 200);
      assert(
        (queue.body as { data: { id: string }[] }).data.some(
          (m) => m.id === draftMedia.id,
        ),
      );
      const before = await f.service.client.mediaAsset.findUniqueOrThrow({
        where: { id: draftMedia.id },
      });
      assert.equal(before.status, 'DRAFT');
      assert.equal(before.reviewedAt, null);
      const reject = await f.call(
        'post',
        `admin/media-assets/${draftMedia.id}/reject`,
        { reason: 'Review requires correction' },
      );
      assert.equal(reject.status, 200);
      assert.equal(
        (
          await f.service.client.mediaAsset.findUniqueOrThrow({
            where: { id: draftMedia.id },
          })
        ).status,
        'ARCHIVED',
      );
      const invalidMedia = await f.createMedia('IMAGE', false);
      await f.service.client.mediaAsset.update({
        where: { id: invalidMedia.id },
        data: { license: '' },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `admin/media-assets/${invalidMedia.id}/approve`,
            {},
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await f.service.client.mediaAsset.findUniqueOrThrow({
            where: { id: invalidMedia.id },
          })
        ).status,
        'DRAFT',
      );
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: empty.id },
          })
        ).status,
        'DRAFT',
      );
      for (const role of ['STUDENT', 'TEACHER'])
        assert.equal(
          (
            await f.call(
              'get',
              `admin/topics/${empty.id}/readiness`,
              undefined,
              role,
            )
          ).status,
          403,
        );
      assert.equal(
        (await f.call('get', 'admin/topics/missing/readiness')).status,
        404,
      );
      assert.equal((first.body as ErrorResponse).error, undefined);
    }));
});

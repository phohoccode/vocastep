import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { adminFixture } from './support/admin-fixture';
import { ImportService } from '../src/content-import/import.service';
import {
  ImportRepository,
  type ImportUnitOfWork,
} from '../src/content-import/import.repository';
import type {
  CommitImportDto,
  ImportDecisionDto,
  PreviewImportDto,
} from '../src/content-import/import.dto';
import { ContentConflictException } from '../src/admin/content-errors';
import { PublicationService } from '../src/admin/publication.service';
import { editorialTopicInclude } from '../src/admin/publication.service';
import { decode } from '../src/content-import/import.engine';
import type { PrismaService } from '../src/prisma/prisma.service';
import request from 'supertest';
// Read the actual frontend decoders: this is a cross-app contract acceptance test,
// not a second copy of the browser response schema.
import {
  isImportPreviewResult,
  isImportBatchCreatedResult,
  isImportBatchView,
  isImportPersistedRow,
  isImportActionResult,
} from '../../web/src/lib/admin-import-contracts';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
const actor = (f: Fixture) => f.owned.users[0];
const input = (
  f: Fixture,
  suffix = 'text',
  rows = [
    {
      headword: `${f.namespace} word`,
      meaningVi: 'nghĩa tự soạn',
      cefrLevel: 'A1',
    },
  ],
): PreviewImportDto => ({
  schemaVersion: 1,
  duplicatePolicy: 'REVIEW',
  sourceDeclaration: {
    kind: 'SELF_AUTHORED',
    provider: 'Isolated synthetic fixture',
  },
  target: {
    newTopic: {
      slug: `${f.namespace}-${suffix}`,
      title: 'Import fixture',
      description: 'Test-only text',
      cefrLevel: 'A1',
    },
  },
  input: { format: 'JSON', rows },
});
const importer = (f: Fixture) =>
  new ImportService(new ImportRepository(f.service));
interface Created {
  batchId: string;
  previewHash: string;
  revision: number;
  rows: { id: string; rowNumber: number }[];
}
interface Result {
  batchId: string;
  topicId: string;
  status: string;
  revision: number;
  counts: Record<string, number>;
  rows: {
    id: string;
    status: string;
    result: { entryId: string; senseId: string } | null;
  }[];
}
const decision = (
  rowId: string,
  extra: Partial<ImportDecisionDto> = {},
): ImportDecisionDto => ({
  rowId,
  action: 'CREATE',
  confirmCefr: true,
  confirmSourceRights: true,
  confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
  ...extra,
});
const commitInput = (
  created: Created,
  decisions = created.rows.map((row) => decision(row.id)),
): CommitImportDto => ({
  expectedRevision: 1,
  previewHash: created.previewHash,
  decisions,
});
const create = async (
  f: Fixture,
  source = input(f),
  service = importer(f),
  key = randomUUID(),
) => decode<Created>(await service.create(actor(f), key, source));
const commit = async (
  f: Fixture,
  created: Created,
  service = importer(f),
  body = commitInput(created),
  key = randomUUID(),
) => decode<Result>(await service.commit(actor(f), created.batchId, key, body));

class FaultRepository extends ImportRepository {
  failure: 'sense' | 'row-audit' | 'completion' | null = null;
  constructor(prisma: PrismaService) {
    super(prisma);
  }
  override transaction<T>(
    run: (unit: ImportUnitOfWork) => Promise<T>,
  ): Promise<T> {
    return super.transaction(async (unit) => {
      const sense = unit.createSense.bind(unit),
        audit = unit.audit.bind(unit);
      unit.createSense = (data) => {
        if (this.failure === 'sense' && data.meaningVi === 'transient') {
          this.failure = null;
          throw Object.assign(new Error('synthetic'), { code: 'P1001' });
        }
        return sense(data);
      };
      unit.audit = (...args) => {
        if (
          (this.failure === 'row-audit' &&
            args[1] === 'content.import.row.commit') ||
          (this.failure === 'completion' &&
            args[1] === 'content.import.complete')
        ) {
          this.failure = null;
          throw new Error('Synthetic rollback');
        }
        return audit(...args);
      };
      return run(unit);
    });
  }
}

void describe('bulk text import on guarded local database', () => {
  void it('runs CSV preview/create/commit/results through actual HTTP/auth/Prisma and hides foreign batches', async () => {
    await adminFixture(async (f) => {
      const source = input(f, 'http');
      source.input = {
        format: 'CSV',
        csv: `\uFEFFheadword,meaningVi,cefrLevel\n${f.namespace} word,nghĩa tự soạn,A1`,
      };
      const send = (path: string) =>
        request(f.app.getHttpServer())
          .post('/api/v1/admin/content-imports' + path)
          .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
          .set('Origin', 'http://localhost:3000');
      const preview = await send('/preview').send(source).expect(200);
      assert(isImportPreviewResult((preview.body as { data: unknown }).data));
      assert.equal(
        (preview.body as { data: { summary: { valid: number } } }).data.summary
          .valid,
        1,
      );
      const response = await send('')
        .set('Idempotency-Key', randomUUID())
        .send(source)
        .expect(201);
      const saved = (response.body as { data: Created }).data;
      assert(isImportBatchCreatedResult(saved));
      const committed = await send(`/${saved.batchId}/commit`)
        .set('Idempotency-Key', randomUUID())
        .send(commitInput(saved))
        .expect(200);
      assert.equal(
        (committed.body as { data: Result }).data.status,
        'SUCCEEDED',
      );
      assert(isImportActionResult((committed.body as { data: unknown }).data));
      const page = await f.call(
        'get',
        `admin/content-imports/${saved.batchId}/rows?limit=1`,
      );
      assert.equal(page.status, 200);
      assert.equal((page.body as { meta: { total: number } }).meta.total, 1);
      assert(
        (page.body as { data: unknown[] }).data.every(isImportPersistedRow),
      );
      const status = await f.call(
        'get',
        `admin/content-imports/${saved.batchId}`,
      );
      assert(isImportBatchView((status.body as { data: unknown }).data));
      await f.service.client.user.update({
        where: { id: f.owned.users[2] },
        data: { role: 'ADMIN' },
      });
      assert.equal(
        (
          await f.call(
            'get',
            `admin/content-imports/${saved.batchId}`,
            undefined,
            'TEACHER',
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `admin/content-imports/${saved.batchId}/rows`,
            undefined,
            'TEACHER',
          )
        ).status,
        404,
      );
    });
  });
  void it('preserves source assertions and exposes every staged row beyond the 50-row create response without domain writes', async () => {
    await adminFixture(async (f) => {
      const service = importer(f);
      const domainCounts = () =>
        Promise.all([
          f.service.client.topic.count(),
          f.service.client.vocabularyEntry.count(),
          f.service.client.vocabularySense.count(),
          f.service.client.topicVocabulary.count(),
        ]);
      const before = await domainCounts();
      const source = input(
        f,
        'pagination',
        Array.from({ length: 60 }, (_, index) => ({
          headword: `${f.namespace} word ${index}`,
          meaningVi: `nghĩa tự soạn ${index}`,
          cefrLevel: 'A1',
        })),
      );
      source.sourceDeclaration = {
        kind: 'SELF_AUTHORED',
        provider: 'Stage 3 fixture author',
        attribution: 'Nội dung tự soạn cho kiểm thử',
      };
      const preview = await service.preview(source);
      assert.equal(preview.summary.total, 60);
      assert.equal(preview.rows.length, 50);
      assert.equal(preview.truncated, true);
      assert.deepEqual(await domainCounts(), before);
      const saved = await create(f, source, service);
      assert.equal(saved.rows.length, 50);
      assert.deepEqual(await domainCounts(), before);
      const persisted =
        await f.service.client.contentImportBatch.findUniqueOrThrow({
          where: { id: saved.batchId },
        });
      assert.deepEqual(persisted.sourceDeclaration, source.sourceDeclaration);
      const page1 = await service.rows(actor(f), saved.batchId, {
        page: 1,
        limit: 50,
      });
      const page2 = await service.rows(actor(f), saved.batchId, {
        page: 2,
        limit: 50,
      });
      assert.equal(page1.data.length, 50);
      assert.equal(page2.data.length, 10);
      assert.equal(page2.meta.total, 60);
      assert.equal(page2.meta.totalPages, 2);
      assert(page1.data.every(isImportPersistedRow));
      assert(page2.data.every(isImportPersistedRow));
      const allRows = [...page1.data, ...page2.data];
      assert.equal(new Set(allRows.map((row) => row.id)).size, 60);
      const result = await commit(
        f,
        saved,
        service,
        commitInput(
          saved,
          allRows.map((row) => decision(row.id)),
        ),
      );
      assert.equal(result.counts.COMMITTED_DRAFT, 60);
      assert.equal(result.counts.SKIPPED ?? 0, 0);
      assert(isImportActionResult(result));
      const after = await f.service.client.contentImportBatch.findUniqueOrThrow(
        { where: { id: saved.batchId } },
      );
      assert.deepEqual(after.sourceDeclaration, source.sourceDeclaration);
    });
  });
  void it('preview and staging never create domain content; commit two senses into one DRAFT entry', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        source = input(f, 'multi', [
          {
            headword: `${f.namespace} word`,
            meaningVi: 'nghĩa một',
            cefrLevel: 'A1',
          },
          {
            headword: `${f.namespace} word`,
            meaningVi: 'nghĩa hai',
            cefrLevel: 'A1',
          },
        ]);
      const before = await f.service.client.vocabularyEntry.count();
      const preview = await service.preview(source);
      assert.equal(preview.summary.valid, 2);
      const saved = await create(f, source, service);
      assert.equal(await f.service.client.vocabularyEntry.count(), before);
      assert.equal(
        await f.service.client.topic.count({
          where: { slug: source.target.newTopic!.slug },
        }),
        0,
      );
      const result = await commit(f, saved, service);
      assert.equal(result.status, 'SUCCEEDED');
      assert.equal(result.counts.COMMITTED_DRAFT, 2);
      assert.equal(
        new Set(result.rows.map((row) => row.result!.entryId)).size,
        1,
      );
      const topic = await f.service.client.topic.findUniqueOrThrow({
        where: { id: result.topicId },
        include: editorialTopicInclude,
      });
      assert.equal(topic.status, 'DRAFT');
      assert.equal(topic.publishedAt, null);
      assert.deepEqual(
        topic.vocabulary.map((row) => row.displayOrder),
        [0, 1],
      );
      assert(
        topic.vocabulary.every(
          (row) =>
            row.vocabularySense.status === 'DRAFT' &&
            row.vocabularySense.entry.status === 'DRAFT',
        ),
      );
      assert(new PublicationService().topicIssues(topic).length > 0);
      assert.equal(
        (await f.call('post', `admin/topics/${topic.id}/publish`, {})).status,
        400,
      );
      assert.equal((await f.call('get', `topics/${topic.slug}`)).status, 404);
    });
  });
  void it('replays create/commit exactly after lost response and rejects changed payload/key reuse', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        source = input(f),
        key = randomUUID();
      const saved = await create(f, source, service, key);
      const body = commitInput(saved),
        commitKey = randomUUID();
      const first = await commit(f, saved, service, body, commitKey);
      assert.deepEqual(await create(f, source, service, key), saved);
      assert.deepEqual(await commit(f, saved, service, body, commitKey), first);
      await assert.rejects(
        service.create(actor(f), key, {
          ...source,
          sourceDeclaration: {
            ...source.sourceDeclaration,
            provider: 'changed',
          },
        }),
        ContentConflictException,
      );
      await assert.rejects(
        service.commit(actor(f), saved.batchId, commitKey, {
          ...body,
          expectedRevision: 2,
        }),
        ContentConflictException,
      );
      assert.equal(
        await f.service.client.vocabularyEntry.count({
          where: { id: first.rows[0].result!.entryId },
        }),
        1,
      );
      await service.retry(actor(f), saved.batchId, randomUUID(), {
        expectedRevision: first.revision,
        rowIds: [saved.rows[0].id],
      });
      assert.equal(
        (
          await f.service.client.contentImportRow.findUniqueOrThrow({
            where: { id: saved.rows[0].id },
          })
        ).attempts,
        1,
      );
    });
  });
  void it('persists accurate partial failure and retries only transient rows with unchanged frozen input', async () => {
    await adminFixture(async (f) => {
      const repo = new FaultRepository(f.service),
        service = new ImportService(repo);
      const saved = await create(
        f,
        input(f, 'retry', [
          {
            headword: `${f.namespace} first`,
            meaningVi: 'first',
            cefrLevel: 'A1',
          },
          {
            headword: `${f.namespace} second`,
            meaningVi: 'transient',
            cefrLevel: 'A1',
          },
        ]),
        service,
      );
      repo.failure = 'sense';
      const first = await commit(f, saved, service);
      assert.equal(first.status, 'PARTIAL_FAILED');
      assert(isImportActionResult(first));
      assert.equal(first.counts.COMMITTED_DRAFT, 1);
      assert.equal(first.counts.FAILED, 1);
      assert.equal(
        await f.service.client.vocabularyEntry.count({
          where: { normalizedHeadword: `${f.namespace} second` },
        }),
        0,
      );
      const retryKey = randomUUID(),
        retryBody = {
          expectedRevision: first.revision,
          rowIds: saved.rows.map((row) => row.id),
        };
      const retried = decode<Result>(
        await service.retry(actor(f), saved.batchId, retryKey, retryBody),
      );
      assert.equal(retried.status, 'SUCCEEDED');
      assert(isImportActionResult(retried));
      assert.equal(retried.counts.COMMITTED_DRAFT, 2);
      assert.deepEqual(
        await service.retry(actor(f), saved.batchId, retryKey, retryBody),
        retried,
      );
      const rows = await f.service.client.contentImportRow.findMany({
        where: { batchId: saved.batchId },
        orderBy: { rowNumber: 'asc' },
      });
      assert.deepEqual(
        rows.map((row) => row.attempts),
        [1, 2],
      );
      assert(
        !JSON.stringify(rows[1].diagnostics).includes('DATABASE_UNAVAILABLE'),
      );
    });
  });
  void it('resumes expired interrupted action without repeating a committed row', async () => {
    await adminFixture(async (f) => {
      const repo = new FaultRepository(f.service),
        service = new ImportService(repo),
        saved = await create(f, input(f), service);
      repo.failure = 'completion';
      const key = randomUUID(),
        body = commitInput(saved);
      await assert.rejects(service.commit(actor(f), saved.batchId, key, body));
      await assert.rejects(
        service.commit(actor(f), saved.batchId, key, body),
        ContentConflictException,
      );
      await f.service.client.contentImportAction.update({
        where: {
          batchId_operation_key: {
            batchId: saved.batchId,
            operation: 'COMMIT',
            key,
          },
        },
        data: { leaseUntil: new Date(0) },
      });
      const result = await commit(f, saved, service, body, key);
      assert.equal(result.status, 'SUCCEEDED');
      assert.equal(
        (
          await f.service.client.contentImportRow.findUniqueOrThrow({
            where: { id: saved.rows[0].id },
          })
        ).attempts,
        1,
      );
    });
  });
  void it('rolls back domain writes when row audit fails', async () => {
    await adminFixture(async (f) => {
      const repo = new FaultRepository(f.service),
        service = new ImportService(repo),
        saved = await create(f, input(f), service);
      repo.failure = 'row-audit';
      const result = await commit(f, saved, service);
      assert.equal(result.status, 'FAILED');
      assert.equal(
        await f.service.client.vocabularyEntry.count({
          where: { normalizedHeadword: `${f.namespace} word` },
        }),
        0,
      );
      assert.equal(
        await f.service.client.topicVocabulary.count({
          where: { topicId: result.topicId },
        }),
        0,
      );
      await assert.rejects(
        service.retry(actor(f), saved.batchId, randomUUID(), {
          expectedRevision: result.revision,
          rowIds: [saved.rows[0].id],
        }),
        ContentConflictException,
      );
    });
  });
  void it('enforces owner scope and current ACTIVE ADMIN before commit', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        saved = await create(f);
      for (const read of [
        () => service.get(f.owned.users[1], saved.batchId),
        () =>
          service.rows(f.owned.users[1], saved.batchId, { page: 1, limit: 20 }),
      ])
        await assert.rejects(read, NotFoundException);
      await assert.rejects(
        service.commit(
          f.owned.users[1],
          saved.batchId,
          randomUUID(),
          commitInput(saved),
        ),
        ForbiddenException,
      );
      await f.service.client.user.update({
        where: { id: actor(f) },
        data: { status: 'INACTIVE' },
      });
      await assert.rejects(
        service.commit(
          actor(f),
          saved.batchId,
          randomUUID(),
          commitInput(saved),
        ),
        ForbiddenException,
      );
      assert.equal(
        await f.service.client.topic.count({
          where: { slug: `${f.namespace}-text` },
        }),
        0,
      );
    });
  });
  void it('requires explicit existing-entry decision, reuses exact sense and never overwrites', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        saved = await create(f),
        first = await commit(f, saved);
      const source = { ...input(f), target: { topicId: first.topicId } };
      const preview = await service.preview(source);
      assert(preview.rows[0].existing?.senseIds.length);
      const next = await create(f, source);
      const reused = await commit(
        f,
        next,
        service,
        commitInput(next, [
          decision(next.rows[0].id, {
            action: 'REUSE',
            entryId: first.rows[0].result!.entryId,
            senseId: first.rows[0].result!.senseId,
          }),
        ]),
      );
      assert.equal(reused.counts.REUSED, 1);
      assert.equal(
        await f.service.client.topicVocabulary.count({
          where: { topicId: first.topicId },
        }),
        1,
      );
      const third = await create(f, source);
      const conflict = await commit(f, third);
      assert.equal(conflict.status, 'FAILED');
      const sense = await f.service.client.vocabularySense.findUniqueOrThrow({
        where: { id: first.rows[0].result!.senseId },
      });
      assert.equal(sense.meaningVi, 'nghĩa tự soạn');
    });
  });
  void it('protects against concurrent creates and concurrent batches with the same headword', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        key = randomUUID(),
        source = input(f);
      const [a, replay] = await Promise.all([
        create(f, source, service, key),
        create(f, source, service, key),
      ]);
      assert.deepEqual(a, replay);
      const b = await create(f, input(f, 'second'));
      const outcomes = await Promise.all([commit(f, a), commit(f, b)]);
      assert.deepEqual(outcomes.map((result) => result.status).sort(), [
        'FAILED',
        'SUCCEEDED',
      ]);
      assert.equal(
        await f.service.client.vocabularyEntry.count({
          where: { normalizedHeadword: `${f.namespace} word` },
        }),
        1,
      );
    });
  });
  void it('blocks duplicate file rows and stale preview; unselected invalid rows become skipped', async () => {
    await adminFixture(async (f) => {
      const service = importer(f),
        row = {
          headword: `${f.namespace} word`,
          meaningVi: 'nghĩa',
          cefrLevel: 'A1',
        };
      const saved = await create(f, input(f, 'duplicate', [row, row]));
      await assert.rejects(
        service.commit(
          actor(f),
          saved.batchId,
          randomUUID(),
          commitInput(saved),
        ),
        ContentConflictException,
      );
      await assert.rejects(
        service.commit(actor(f), saved.batchId, randomUUID(), {
          ...commitInput(saved),
          previewHash: '0'.repeat(64),
        }),
        ContentConflictException,
      );
      const result = await commit(
        f,
        saved,
        service,
        commitInput(saved, [decision(saved.rows[0].id)]),
      );
      assert.equal(result.counts.SKIPPED, 1);
      assert.equal(result.counts.COMMITTED_DRAFT, 1);
    });
  });
});

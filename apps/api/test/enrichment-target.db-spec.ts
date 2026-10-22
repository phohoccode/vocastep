import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { ArgumentsHost } from '@nestjs/common';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import {
  dictionaryTestConfig,
  dictionaryJson,
  freeDictionaryFixture,
  ScriptedDictionaryFetch,
} from './support/dictionary-fixtures';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import {
  getRequestId,
  type CorrelatedRequest,
} from '../src/common/http/request-id.middleware';
import { EnrichmentService } from '../src/enrichment/enrichment.service';
import type { EnrichmentTargetDto } from '../src/enrichment/enrichment.dto';
import type { Candidate } from '../src/enrichment/enrichment.types';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface CreatedBatch {
  batchId: string;
  revision: number;
  previewHash: string;
  rows: { id: string }[];
}
interface Imported {
  topicId: string;
  status: string;
  rows: { result: { entryId: string; senseId: string } }[];
}
interface View {
  id: string;
  status: string;
  failureCode: string | null;
  candidates: Candidate[];
}
const data = <T>(response: request.Response) =>
  (response.body as { data: T }).data;
const send = (f: Fixture, path: string, role = 'ADMIN') => {
  const req = request(f.app.getHttpServer())
    .post('/api/v1/admin/' + path)
    .set('Origin', 'http://localhost:3000');
  const token = f.principals.get(role);
  return token ? req.set('Authorization', 'Bearer ' + token) : req;
};
const domain = (f: Fixture) =>
  Promise.all([
    f.service.client.topic.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.vocabularyEntry.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.vocabularySense.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.topicVocabulary.findMany({
      orderBy: [{ topicId: 'asc' }, { vocabularySenseId: 'asc' }],
    }),
  ]);
async function importDraft(f: Fixture): Promise<EnrichmentTargetDto> {
  const source = {
    schemaVersion: 1,
    duplicatePolicy: 'REVIEW',
    sourceDeclaration: {
      kind: 'SELF_AUTHORED',
      provider: 'Isolated Stage 3 fixture',
    },
    target: {
      newTopic: {
        slug: f.namespace + '-import-enrichment',
        title: 'Isolated import fixture',
        description: 'Self-authored test data',
        cefrLevel: 'A1',
      },
    },
    input: {
      format: 'JSON',
      rows: [
        {
          headword: 'accommodation',
          meaningVi: 'nghĩa tự soạn cho test',
          cefrLevel: 'A1',
        },
      ],
    },
  };
  const before = await domain(f);
  await send(f, 'content-imports/preview').send(source).expect(200);
  assert.deepEqual(await domain(f), before);
  const saved = data<CreatedBatch>(
    await send(f, 'content-imports')
      .set('Idempotency-Key', randomUUID())
      .send(source)
      .expect(201),
  );
  assert.deepEqual(await domain(f), before);
  const committed = data<Imported>(
    await send(f, `content-imports/${saved.batchId}/commit`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedRevision: saved.revision,
        previewHash: saved.previewHash,
        decisions: saved.rows.map((row) => ({
          rowId: row.id,
          action: 'CREATE',
          confirmSourceRights: true,
          confirmCefr: true,
          confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
        })),
      })
      .expect(200),
  );
  assert.equal(committed.status, 'SUCCEEDED');
  return {
    topicId: committed.topicId,
    entryId: committed.rows[0].result.entryId,
    senseId: committed.rows[0].result.senseId,
  };
}

void describe('04E target resolution: real Stage 3/Nest/Prisma, intercepted upstream only', () => {
  void it('resolves Stage 3 DRAFT result IDs for synthetic/live/no-match without domain changes or duplicates', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const target = await importDraft(f);
        const before = await domain(f);
        assert.deepEqual(
          before.map((rows) => rows.length),
          [1, 1, 1, 1],
        );
        assert.equal(before[0][0].status, 'DRAFT');
        assert.equal(before[0][0].publishedAt, null);
        assert.equal(before[1][0].status, 'DRAFT');
        assert.equal(before[2][0].status, 'DRAFT');
        const targetResponse = await request(f.app.getHttpServer())
          .get('/api/v1/admin/enrichments/target')
          .query(target)
          .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
          .expect(200);
        assert(
          data<{ senseIds: string[] }>(targetResponse).senseIds.includes(
            target.senseId!,
          ),
        );
        for (const provider of ['SYNTHETIC', 'free_dictionary']) {
          upstream.handler = (url) => {
            assert.equal(url.pathname, '/api/v2/entries/en/accommodation');
            return Promise.resolve(
              dictionaryJson([
                { ...freeDictionaryFixture[0], word: 'accommodation' },
              ]),
            );
          };
          const v = data<View>(
            await send(f, 'enrichments/lookup')
              .send({ key: randomUUID(), target, provider })
              .expect(200),
          );
          assert.equal(v.status, 'CANDIDATES_AVAILABLE');
          assert(v.candidates.length > 0);
          assert.equal(v.candidates[0].values.headword, 'accommodation');
        }
        assert.equal(upstream.calls.length, 1);
        upstream.handler = () =>
          Promise.resolve(
            dictionaryJson({ message: 'No fixture result' }, 404),
          );
        const noMatch = data<View>(
          await send(f, 'enrichments/lookup')
            .send({ key: randomUUID(), target, provider: 'FREE_DICTIONARY' })
            .expect(200),
        );
        assert.equal(noMatch.status, 'NO_MATCH');
        assert.equal(noMatch.failureCode, null);
        assert.deepEqual(noMatch.candidates, []);
        assert.equal(upstream.calls.length, 2);
        assert.deepEqual(await domain(f), before);
        assert.equal(await f.service.client.enrichmentDecision.count(), 0);
        assert.equal(await f.service.client.learningSession.count(), 0);
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });

  void it('correlates generic target 404 with resolver call sites, rejects wrong entity/stale relations and preserves authorization', async () => {
    const upstream = new ScriptedDictionaryFetch();
    const traces = new Map<
      string,
      { method: string; path: string; type: string; origin?: string }
    >();
    // Nest binds filters during init, so observe before constructing the fixture.
    const originalCatch = Reflect.get<ApiExceptionFilter, 'catch'>(
      ApiExceptionFilter.prototype,
      'catch',
    );
    const capture = mock.method(
      ApiExceptionFilter.prototype,
      'catch',
      function (this: ApiExceptionFilter, error: unknown, host: ArgumentsHost) {
        const req = host.switchToHttp().getRequest<CorrelatedRequest>();
        traces.set(getRequestId(req), {
          method: req.method,
          path: req.path,
          type: error instanceof Error ? error.constructor.name : 'Unknown',
          origin:
            error instanceof Error
              ? error.stack?.match(/enrichment\.repository\.ts:\d+:\d+/)?.[0]
              : undefined,
        });
        return originalCatch.call(this, error, host);
      },
    );
    try {
      await adminFixture(
        async (f) => {
          const target = await importDraft(f);
          const unrelated = await f.createTopic('unrelated');
          const before = await domain(f);
          const service = f.app.get(EnrichmentService);
          const originalLookup = service.lookup.bind(service);
          const entered: {
            target: Parameters<EnrichmentService['lookup']>[1]['target'];
            provider: string;
          }[] = [];
          // Forward every invocation to the real implementation; observe DTO transform only.
          const observe = mock.method(
            service,
            'lookup',
            (...args: Parameters<EnrichmentService['lookup']>) => {
              const [, dto] = args;
              entered.push({
                target: { ...dto.target },
                provider: dto.provider,
              });
              return originalLookup(...args);
            },
          );
          try {
            const invalid = [
              ['missing-topic', { ...target, topicId: 'topic-1' }],
              ['missing-entry', { ...target, entryId: 'missing-entry' }],
              ['entry-id-as-topic', { ...target, topicId: target.entryId }],
              ['sense-id-as-entry', { ...target, entryId: target.senseId! }],
              ['entry-id-as-sense', { ...target, senseId: target.entryId }],
              ['unrelated-topic', { ...target, topicId: unrelated.id }],
            ] as const;
            for (const [label, invalidTarget] of invalid) {
              const requestId = '04e-' + label;
              const r = await send(f, 'enrichments/lookup')
                .set('X-Request-ID', requestId)
                .send({
                  key: randomUUID(),
                  target: invalidTarget,
                  provider: 'free_dictionary',
                })
                .expect(404);
              assert.deepEqual(r.body, {
                success: false,
                message: 'Resource not found',
                error: { code: 'NOT_FOUND', details: [] },
                requestId,
              });
              assert.equal(r.headers['x-request-id'], requestId);
              assert.deepEqual(entered.at(-1), {
                target: invalidTarget,
                provider: 'FREE_DICTIONARY',
              });
              const trace = traces.get(requestId)!;
              assert.equal(trace.method, 'POST');
              assert.equal(trace.path, '/api/v1/admin/enrichments/lookup');
              assert.equal(trace.type, 'NotFoundException');
              assert.match(
                trace.origin!,
                /^enrichment\.repository\.ts:\d+:\d+$/,
              );
              console.info(
                'TRACE target404',
                JSON.stringify({
                  requestId,
                  label,
                  ...trace,
                  providerInvoked: false,
                }),
              );
            }
            assert.equal(upstream.calls.length, 0);
            assert.equal(
              await f.service.client.enrichmentSuggestion.count(),
              0,
            );
            assert.deepEqual(await domain(f), before);
            const payload = {
              key: randomUUID(),
              target,
              provider: 'FREE_DICTIONARY',
            };
            const count = entered.length;
            for (const [role, status] of [
              ['ANONYMOUS', 401],
              ['STUDENT', 403],
              ['TEACHER', 403],
            ] as const)
              await send(f, 'enrichments/lookup', role)
                .send(payload)
                .expect(status);
            assert.equal(entered.length, count);
            assert.equal(upstream.calls.length, 0);
            const good = data<View>(
              await send(f, 'enrichments/lookup').send(payload).expect(200),
            );
            assert.equal(good.status, 'CANDIDATES_AVAILABLE');
            assert.equal(upstream.calls.length, 1);
            await f.service.client.user.update({
              where: { id: f.owned.users[2] },
              data: { role: 'ADMIN' },
            });
            await request(f.app.getHttpServer())
              .get('/api/v1/admin/enrichments/' + good.id)
              .set('Authorization', 'Bearer ' + f.principals.get('TEACHER')!)
              .expect(404);
            // The relation can disappear while a modal is open; no record needs to be deleted.
            assert.equal(
              (
                await f.call(
                  'delete',
                  `admin/topics/${target.topicId}/vocabulary/${target.senseId}`,
                )
              ).status,
              204,
            );
            const stale = await send(f, 'enrichments/lookup')
              .set('X-Request-ID', '04e-stale-relation')
              .send({ ...payload, key: randomUUID() })
              .expect(404);
            assert.equal(
              (stale.body as { error: { code: string } }).error.code,
              'NOT_FOUND',
            );
            assert.equal(upstream.calls.length, 1);
            assert.equal(
              await f.service.client.enrichmentSuggestion.count(),
              1,
            );
            await f.service.client.user.update({
              where: { id: f.owned.users[0] },
              data: { status: 'INACTIVE' },
            });
            await send(f, 'enrichments/lookup').send(payload).expect(401);
            assert.equal(upstream.calls.length, 1);
          } finally {
            observe.mock.restore();
          }
        },
        true,
        dictionaryTestConfig(),
        upstream,
      );
    } finally {
      capture.mock.restore();
    }
  });
});

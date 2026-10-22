import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import {
  EnrichmentRepository,
  type EnrichmentUnitOfWork,
} from '../src/enrichment/enrichment.repository';
import { EnrichmentService } from '../src/enrichment/enrichment.service';
import { EnrichmentSettings } from '../src/enrichment/enrichment.settings';
import { ProviderRunner } from '../src/enrichment/provider.runner';
import { SyntheticProvider } from './support/synthetic.provider';
import type { Candidate } from '../src/enrichment/enrichment.types';
import type {
  EnrichmentDecisionDto,
  EnrichmentTargetDto,
} from '../src/enrichment/enrichment.dto';
import {
  PublicationService,
  editorialTopicInclude,
} from '../src/admin/publication.service';
import { ConfigService } from '@nestjs/config';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface View {
  id: string;
  status: string;
  revision: number;
  targetHash: string;
  candidates: Candidate[];
  failureCode: string | null;
  expired: boolean;
  decisions: {
    provenance: Record<
      string,
      { kind: string; valueHash: string; rights: { attribution: string } }
    >;
    result: unknown;
  }[];
}
const data = <T>(response: request.Response): T =>
  (response.body as { data: T }).data;
const post = (f: Fixture, path: string, body: object, role = 'ADMIN') =>
  request(f.app.getHttpServer())
    .post('/api/v1/admin/enrichments/' + path)
    .set('Origin', 'http://localhost:3000')
    .set('Authorization', 'Bearer ' + f.principals.get(role)!)
    .send(body);
async function target(
  f: Fixture,
  headword?: string,
): Promise<EnrichmentTargetDto & { senseId: string }> {
  const topic = await f.createTopic(),
    entry = await f.createEntry('enrichment'),
    sense = await f.createSense(entry.id);
  if (headword)
    assert.equal(
      (
        await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
          headword,
        })
      ).status,
      200,
    );
  assert.equal(
    (
      await f.call('post', `admin/topics/${topic.id}/vocabulary`, {
        vocabularySenseId: sense.id,
        displayOrder: 0,
      })
    ).status,
    201,
  );
  return { topicId: topic.id, entryId: entry.id, senseId: sense.id };
}
async function lookup(
  f: Fixture,
  t: EnrichmentTargetDto,
  key = randomUUID(),
): Promise<View> {
  const r = await post(f, 'lookup', { key, target: t, provider: 'SYNTHETIC' });
  assert.equal(r.status, 200);
  return data<View>(r);
}
const decision = (
  v: View,
  extra: Partial<EnrichmentDecisionDto> = {},
): EnrichmentDecisionDto => ({
  key: randomUUID(),
  expectedRevision: v.revision,
  expectedTargetHash: v.targetHash,
  action: 'ACCEPT',
  candidateId: v.candidates[0]?.id,
  fields: ['definitionEn'],
  overwriteFields: [],
  confirmSourceRights: true,
  ...extra,
});
const decide = (f: Fixture, v: View, body = decision(v)) =>
  post(f, `${v.id}/decide`, body);
const settings = () =>
  new EnrichmentSettings(
    new ConfigService({
      NODE_ENV: 'test',
      ENRICHMENT_ENABLED: 'true',
      ENRICHMENT_SYNTHETIC_ENABLED: 'true',
      DATABASE_URL: `mysql://127.0.0.1:3306/${process.env.VOCASTEP_LEARNING_TEST_DATABASE}`,
    }),
    new SyntheticProvider(),
  );

class FailingRepository extends EnrichmentRepository {
  override transaction<T>(
    run: (unit: EnrichmentUnitOfWork) => Promise<T>,
  ): Promise<T> {
    return super.transaction((unit) => {
      unit.audit = () => {
        throw new Error('Synthetic audit rollback');
      };
      return run(unit);
    });
  }
}

void describe('Stage 4 HTTP + real isolated DB (offline synthetic)', () => {
  void it('defaults OFF, retains admin boundary and leaves Stage 3 available', async () => {
    await adminFixture(async (f) => {
      const t = await target(f);
      assert.equal(
        (
          await post(f, 'lookup', {
            key: randomUUID(),
            target: t,
            provider: 'SYNTHETIC',
          })
        ).status,
        503,
      );
      assert.equal(
        (
          await post(
            f,
            'lookup',
            { key: randomUUID(), target: t, provider: 'SYNTHETIC' },
            'STUDENT',
          )
        ).status,
        403,
      );
      assert.equal(
        (await f.call('get', 'admin/enrichments/capabilities')).status,
        200,
      );
      const preview = await f.call('post', 'admin/content-imports/preview', {
        schemaVersion: 1,
        duplicatePolicy: 'REVIEW',
        sourceDeclaration: { kind: 'SELF_AUTHORED', provider: 'Synthetic' },
        target: { topicId: t.topicId },
        input: {
          format: 'JSON',
          rows: [
            {
              headword: 'offline fixture',
              meaningVi: 'test-only',
              cefrLevel: 'A1',
            },
          ],
        },
      });
      assert.equal(preview.status, 200);
      assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
    });
  });
  void it('lookup → compare → edit/apply → reload → replay preserves per-field sources and never publishes', async () => {
    await adminFixture(async (f) => {
      const t = await target(f, 'fixture-multiple'),
        key = randomUUID();
      const v = await lookup(f, t, key);
      assert.equal(v.status, 'CANDIDATES_AVAILABLE');
      assert.equal(v.candidates.length, 3);
      assert.equal((await lookup(f, t, key)).id, v.id);
      const current = await f.call(
        'get',
        `admin/enrichments/target?topicId=${t.topicId}&entryId=${t.entryId}&senseId=${t.senseId}`,
      );
      assert.equal(current.status, 200);
      const body = decision(v, {
        action: 'EDIT',
        candidateId: 'sense-2',
        fields: ['definitionEn', 'ipa', 'meaningVi'],
        overwriteFields: ['meaningVi'],
        edits: [
          {
            field: 'ipa',
            value: '/test/',
            evidence: 'Admin-authored synthetic pronunciation literal',
          },
          {
            field: 'meaningVi',
            value: 'nghĩa tự dựng cho kiểm thử',
            evidence: 'Admin-authored synthetic Vietnamese test value',
          },
        ],
      });
      const applied = await decide(f, v, body);
      assert.equal(applied.status, 200);
      assert.equal(data<{ status: string }>(applied).status, 'ACCEPTED');
      const reloaded = await f.call('get', `admin/enrichments/${v.id}`),
        view = data<View>(reloaded);
      assert.equal(
        view.decisions[0].provenance.definitionEn.kind,
        'provider_evidence',
      );
      assert.equal(view.decisions[0].provenance.ipa.kind, 'manual_review');
      assert.equal(
        view.decisions[0].provenance.ipa.rights.attribution,
        'SYNTHETIC_TEST_ONLY',
      );
      assert.equal(view.decisions[0].provenance.ipa.valueHash.length, 64);
      const entry = await f.service.client.vocabularyEntry.findUniqueOrThrow({
        where: { id: t.entryId },
      });
      const sense = await f.service.client.vocabularySense.findUniqueOrThrow({
        where: { id: t.senseId },
      });
      assert.equal(entry.ipa, '/test/');
      assert.equal(entry.syntheticOnly, true);
      assert.equal(sense.definitionEn, v.candidates[1].values.definitionEn);
      assert.equal(sense.cefrLevel, 'A1');
      assert.equal(sense.status, 'DRAFT');
      assert.equal(entry.status, 'DRAFT');
      const topic = await f.service.client.topic.findUniqueOrThrow({
        where: { id: t.topicId },
        include: editorialTopicInclude,
      });
      assert.equal(topic.status, 'DRAFT');
      assert.equal(topic.publishedAt, null);
      assert(
        new PublicationService()
          .topicIssues(topic)
          .some((e) => e.codes.includes('syntheticContent')),
      );
      assert.equal(await f.service.client.learningSession.count(), 0);
      assert.deepEqual(data(await decide(f, v, body)), data(applied));
      assert.equal(
        (await decide(f, v, { ...body, action: 'ACCEPT' })).status,
        409,
      );
      assert.equal(
        (await decide(f, v, { ...body, key: randomUUID() })).status,
        409,
      );
      assert.equal(
        await f.service.client.enrichmentDecision.count({
          where: { suggestionId: v.id },
        }),
        1,
      );
      assert.equal(
        await f.service.client.auditLog.count({
          where: { targetId: v.id, action: 'content.enrichment.decide' },
        }),
        1,
      );
      assert.equal((await lookup(f, t, key)).status, 'ACCEPTED');
    }, true);
  });
  void it('requires explicit sense/candidate selection, strict target membership, and overwrite confirmation', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        v = await lookup(f, { topicId: t.topicId, entryId: t.entryId });
      assert.equal((await decide(f, v)).status, 400);
      assert.equal(
        (await decide(f, v, decision(v, { senseId: 'unrelated' }))).status,
        400,
      );
      assert.equal(
        (
          await decide(
            f,
            v,
            decision(v, { senseId: t.senseId, candidateId: 'unknown' }),
          )
        ).status,
        400,
      );
      const overwrite = decision(v, {
        senseId: t.senseId,
        action: 'EDIT',
        fields: ['meaningVi'],
        edits: [
          {
            field: 'meaningVi',
            value: 'edited synthetic',
            evidence: 'Manual test author',
          },
        ],
      });
      assert.equal((await decide(f, v, overwrite)).status, 409);
      assert.equal(
        (await decide(f, v, { ...overwrite, overwriteFields: ['meaningVi'] }))
          .status,
        200,
      );
      assert.equal(
        (
          await post(f, 'lookup', {
            key: randomUUID(),
            target: { ...t, senseId: 'missing' },
            provider: 'SYNTHETIC',
          })
        ).status,
        404,
      );
    }, true);
  });
  void it('reject changes only review ledger; ownership, active DB role and idempotency are enforced', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        key = randomUUID(),
        v = await lookup(f, t, key);
      assert.equal(
        (
          await post(f, 'lookup', {
            key,
            target: { topicId: t.topicId, entryId: t.entryId },
            provider: 'SYNTHETIC',
          })
        ).status,
        409,
      );
      const before = await f.service.client.vocabularySense.findUnique({
        where: { id: t.senseId },
      });
      assert.equal(
        (await f.call('get', `admin/enrichments/${v.id}`, undefined, 'TEACHER'))
          .status,
        403,
      );
      await f.service.client.user.update({
        where: { id: f.owned.users[2] },
        data: { role: 'ADMIN' },
      });
      assert.equal(
        (await f.call('get', `admin/enrichments/${v.id}`, undefined, 'TEACHER'))
          .status,
        404,
      );
      const rejected = await decide(
        f,
        v,
        decision(v, { action: 'REJECT', fields: [], candidateId: undefined }),
      );
      assert.equal(rejected.status, 200);
      assert.deepEqual(
        await f.service.client.vocabularySense.findUnique({
          where: { id: t.senseId },
        }),
        before,
      );
      assert.equal(
        (
          await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: t.entryId },
          })
        ).syntheticOnly,
        false,
      );
      await f.service.client.user.update({
        where: { id: f.owned.users[0] },
        data: { status: 'INACTIVE' },
      });
      assert.equal(
        (await f.call('get', `admin/enrichments/${v.id}`)).status,
        401,
      );
    }, true);
  });
  void it('blocks stale revision/target, and atomic audit failure rolls back entry, sense and review', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        v = await lookup(f, t);
      assert.equal(
        (await decide(f, v, decision(v, { expectedRevision: 1 }))).status,
        409,
      );
      const repository = new FailingRepository(f.service);
      const service = new EnrichmentService(
        repository,
        settings(),
        new SyntheticProvider(),
        new ProviderRunner(),
      );
      await assert.rejects(
        service.decide(f.owned.users[0], v.id, decision(v)),
        /Synthetic audit rollback/,
      );
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: t.senseId },
          })
        ).definitionEn,
        null,
      );
      assert.equal(
        (
          await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: t.entryId },
          })
        ).syntheticOnly,
        false,
      );
      assert.equal(
        await f.service.client.enrichmentDecision.count({
          where: { suggestionId: v.id },
        }),
        0,
      );
      assert.equal(
        (
          await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
            where: { id: v.id },
          })
        ).status,
        'CANDIDATES_AVAILABLE',
      );
      await f.call('patch', `admin/vocabulary-senses/${t.senseId}`, {
        definitionEn: 'intervening admin edit',
      });
      assert.equal((await decide(f, v)).status, 409);
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: t.senseId },
          })
        ).definitionEn,
        'intervening admin edit',
      );
    }, true);
  });
  void it('serializes concurrent decisions and replays one durable receipt', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        v = await lookup(f, t),
        body = decision(v);
      const results = await Promise.all([
        decide(f, v, body),
        decide(f, v, body),
      ]);
      assert(results.every((r) => r.status === 200));
      assert.deepEqual(data(results[0]), data(results[1]));
      assert.equal(
        await f.service.client.enrichmentDecision.count({
          where: { suggestionId: v.id },
        }),
        1,
      );
    }, true);
  });
  void it('blocks published entry/sense/topic/shared dependencies and never changes their status', async () => {
    await adminFixture(async (f) => {
      const t = await target(f);
      for (const kind of ['entry', 'sense', 'topic'] as const) {
        if (kind === 'entry')
          await f.service.client.vocabularyEntry.update({
            where: { id: t.entryId },
            data: { status: 'PUBLISHED' },
          });
        if (kind === 'sense')
          await f.service.client.vocabularySense.update({
            where: { id: t.senseId },
            data: { status: 'PUBLISHED' },
          });
        if (kind === 'topic')
          await f.service.client.topic.update({
            where: { id: t.topicId },
            data: { status: 'PUBLISHED' },
          });
        const v = await lookup(f, t);
        assert.equal((await decide(f, v)).status, 409);
        await f.service.client.vocabularyEntry.update({
          where: { id: t.entryId },
          data: { status: 'DRAFT' },
        });
        await f.service.client.vocabularySense.update({
          where: { id: t.senseId },
          data: { status: 'DRAFT' },
        });
        await f.service.client.topic.update({
          where: { id: t.topicId },
          data: { status: 'DRAFT' },
        });
      }
      const shared = await f.createTopic('shared');
      await f.call('post', `admin/topics/${shared.id}/vocabulary`, {
        vocabularySenseId: t.senseId,
        displayOrder: 0,
      });
      await f.service.client.topic.update({
        where: { id: shared.id },
        data: { status: 'PUBLISHED' },
      });
      const v = await lookup(f, t);
      assert.equal((await decide(f, v)).status, 409);
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: shared.id },
          })
        ).status,
        'PUBLISHED',
      );
    }, true);
  });
  void it('CEFR requires reviewed evidence and matching topic level; unknown is never applied', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        v = await lookup(f, t);
      assert.equal(
        (
          await decide(
            f,
            v,
            decision(v, { fields: ['cefrLevel'], confirmCefr: true }),
          )
        ).status,
        400,
      );
      const edit = decision(v, {
        action: 'EDIT',
        fields: ['cefrLevel'],
        overwriteFields: ['cefrLevel'],
        confirmCefr: true,
        edits: [
          {
            field: 'cefrLevel',
            value: 'B1',
            evidence: 'Synthetic manual sense review',
          },
        ],
      });
      assert.equal((await decide(f, v, edit)).status, 400);
      assert.equal(
        (
          await decide(f, v, {
            ...edit,
            edits: [
              {
                field: 'cefrLevel',
                value: 'A1',
                evidence: 'Synthetic manual sense review',
              },
            ],
          })
        ).status,
        200,
      );
    }, true);
  });
  void it('blocked live provider/URL injection never persists; expired candidates are hidden and removed lazily', async () => {
    await adminFixture(async (f) => {
      const t = await target(f);
      for (const provider of [
        'FREE_DICTIONARY',
        'OXFORD',
        'MERRIAM_WEBSTER',
        'CAMBRIDGE',
        'EVP',
      ]) {
        const r = await post(f, 'lookup', {
          key: randomUUID(),
          target: t,
          provider,
        });
        const expected =
          provider === 'FREE_DICTIONARY'
            ? 'LIVE_LOOKUP_DISABLED'
            : ['OXFORD', 'CAMBRIDGE'].includes(provider)
              ? 'MISSING_CREDENTIALS'
              : 'PROVIDER_NOT_APPROVED';
        assert.equal(
          r.status,
          expected === 'PROVIDER_NOT_APPROVED' ? 403 : 503,
        );
        assert.equal(
          (r.body as { error: { code: string } }).error.code,
          expected,
        );
      }
      assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
      assert.equal(
        (
          await post(f, 'lookup', {
            key: randomUUID(),
            target: t,
            provider: 'SYNTHETIC',
            url: 'http://169.254.169.254/',
          })
        ).status,
        400,
      );
      const v = await lookup(f, t);
      await f.service.client.enrichmentSuggestion.update({
        where: { id: v.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      assert.equal((await decide(f, v)).status, 409);
      const expired = data<View>(
        await f.call('get', `admin/enrichments/${v.id}`),
      );
      assert.equal(expired.expired, true);
      assert.deepEqual(expired.candidates, []);
      assert.equal(
        (
          await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
            where: { id: v.id },
          })
        ).candidates,
        null,
      );
    }, true);
  });
  void it('persists no-match and safe provider failure states without modifying domain records', async () => {
    await adminFixture(async (f) => {
      const t = await target(f, 'fixture-no-match');
      assert.equal((await lookup(f, t)).status, 'NO_MATCH');
      for (const [word, code] of [
        ['fixture-malformed', 'PROVIDER_MALFORMED'],
        ['fixture-down', 'PROVIDER_UNAVAILABLE'],
        ['fixture-rate-limit', 'PROVIDER_RATE_LIMIT'],
      ]) {
        await f.call('patch', `admin/vocabulary-entries/${t.entryId}`, {
          headword: word,
        });
        const v = await lookup(f, t);
        assert.equal(v.status, 'FAILED');
        assert.equal(v.failureCode, code);
        assert.deepEqual(v.candidates, []);
      }
      assert.equal(
        (
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: t.senseId },
          })
        ).definitionEn,
        null,
      );
    }, true);
  });
  void it('review history survives detached targets; stale lookup recovery never starts another provider call', async () => {
    await adminFixture(async (f) => {
      const t = await target(f),
        key = randomUUID(),
        v = await lookup(f, t, key);
      await f.service.client.enrichmentSuggestion.update({
        where: { id: v.id },
        data: {
          status: 'FETCHING',
          createdAt: new Date(Date.now() - 31000),
          candidates: [],
        },
      });
      const recovered = await lookup(f, t, key);
      assert.equal(recovered.status, 'FAILED');
      assert.equal(recovered.failureCode, 'PROVIDER_UNAVAILABLE');
      await f.service.client.topicVocabulary.delete({
        where: {
          topicId_vocabularySenseId: {
            topicId: t.topicId,
            vocabularySenseId: t.senseId,
          },
        },
      });
      const response = await f.call('get', `admin/enrichments/${v.id}`);
      assert.equal(response.status, 200);
      assert.equal(data<{ comparison: unknown }>(response).comparison, null);
    }, true);
  });
});

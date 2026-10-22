import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { adminFixture } from './support/admin-fixture';
import {
  dictionaryTestConfig,
  dictionaryJson,
  freeDictionaryFixture,
  ScriptedDictionaryFetch,
} from './support/dictionary-fixtures';
import type { Candidate } from '../src/enrichment/enrichment.types';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface View {
  id: string | null;
  revision: number | null;
  targetHash: string;
  status: string;
  candidates: Candidate[];
  failureCode: string | null;
  applyAllowed: boolean;
  lookupOnly?: boolean;
  requiresTopicForApply?: boolean;
  transient: boolean;
  expiresAt: string | null;
  comparison: {
    topic: unknown;
    entry: { id: string; headword: string; status: string };
    senseIds: string[];
  };
}
const data = <T>(response: request.Response) =>
  (response.body as { data: T }).data;
const error = (response: request.Response) =>
  (
    response.body as {
      error: { code: string; details: { field: string; codes: string[] }[] };
    }
  ).error;
const post = (f: Fixture, path: string, body: object, role = 'ADMIN') => {
  const r = request(f.app.getHttpServer())
    .post(`/api/v1/admin/enrichments/${path}`)
    .set('Origin', 'http://localhost:3000')
    .set('X-Request-ID', '05c-db');
  const token = f.principals.get(role);
  return (token ? r.set('Authorization', 'Bearer ' + token) : r).send(body);
};
const snapshot = (f: Fixture) =>
  Promise.all([
    f.service.client.topic.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.vocabularyEntry.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.vocabularySense.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.topicVocabulary.findMany({
      orderBy: [{ topicId: 'asc' }, { vocabularySenseId: 'asc' }],
    }),
    f.service.client.enrichmentSuggestion.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.enrichmentDecision.findMany({ orderBy: { id: 'asc' } }),
    f.service.client.auditLog.findMany({ orderBy: { id: 'asc' } }),
  ]);
async function word(f: Fixture, headword = 'departure') {
  const entry = await f.createEntry('05c');
  await f.service.client.vocabularyEntry.update({
    where: { id: entry.id },
    data: { headword, normalizedHeadword: headword },
  });
  const sense = await f.createSense(entry.id);
  return { entryId: entry.id, senseId: sense.id };
}
const lookupBody = (target: object, provider = 'SYNTHETIC') => ({
  key: randomUUID(),
  target,
  provider,
});
function decision(v: View) {
  assert(v.id && v.revision !== null);
  return {
    key: randomUUID(),
    expectedRevision: v.revision,
    expectedTargetHash: v.targetHash,
    action: 'ACCEPT',
    candidateId: v.candidates[0].id,
    fields: ['definitionEn'],
    overwriteFields: [],
    confirmSourceRights: true,
  };
}

void describe('05C topicless lookup: real Nest/Prisma, synthetic/intercepted upstream only', () => {
  void it('looks up departure without a topic, compares entry-only/empty-sense targets and never writes any ledger or domain data', async () => {
    const upstream = new ScriptedDictionaryFetch();
    upstream.handler = (url) => {
      assert.equal(url.pathname, '/api/v2/entries/en/departure');
      return Promise.resolve(
        dictionaryJson([{ ...freeDictionaryFixture[0], word: 'departure' }]),
      );
    };
    await adminFixture(
      async (f) => {
        const target = await word(f);
        const empty = await f.createEntry('no-senses');
        const before = await snapshot(f);
        for (const t of [
          { entryId: target.entryId },
          target,
          { ...target, topicId: null },
          { entryId: empty.id },
        ]) {
          const response = await post(f, 'lookup', lookupBody(t)).expect(200);
          const v = data<View>(response);
          assert.equal(v.id, null);
          assert.equal(v.revision, null);
          assert.equal(v.expiresAt, null);
          assert.equal(v.lookupOnly, true);
          assert.equal(v.requiresTopicForApply, true);
          assert.equal(v.applyAllowed, false);
          assert.equal(v.transient, true);
          assert.equal(v.status, 'CANDIDATES_AVAILABLE');
          assert.equal(v.comparison.topic, null);
          if (t.entryId === target.entryId)
            assert.equal(v.candidates[0].values.headword, 'departure');
          assert.match(response.headers['cache-control'], /no-store/);
          assert.equal(response.headers['x-request-id'], '05c-db');
        }
        const live = data<View>(
          await post(f, 'lookup', lookupBody(target, 'free_dictionary')).expect(
            200,
          ),
        );
        assert.equal(live.candidates[0].values.headword, 'departure');
        assert.equal(live.applyAllowed, false); // Even an approved persistence policy cannot turn read-only lookup into apply.
        assert.equal(upstream.calls.length, 1);
        const comparison = await request(f.app.getHttpServer())
          .get('/api/v1/admin/enrichments/target')
          .query(target)
          .set('Authorization', 'Bearer ' + f.principals.get('ADMIN')!)
          .expect(200);
        assert.equal(data<{ topic: unknown }>(comparison).topic, null);
        assert.equal(
          data<{ latestSuggestion: unknown }>(comparison).latestSuggestion,
          null,
        );
        assert.deepEqual(await snapshot(f), before);
        await post(f, 'null/decide', {
          ...decision({ ...live, id: 'not-a-proposal', revision: 1 }),
          candidateId: live.candidates[0].id,
        }).expect(404);
        assert.deepEqual(await snapshot(f), before);
      },
      true,
      dictionaryTestConfig(true),
      upstream,
    );
  });

  void it('permits published read-only lookup but rejects the existing durable apply to published entry/sense', async () => {
    await adminFixture(async (f) => {
      const target = await word(f);
      const topic = await f.createTopic('05c-published');
      await f.call('post', `admin/topics/${topic.id}/vocabulary`, {
        vocabularySenseId: target.senseId,
        displayOrder: 0,
      });
      await f.service.client.vocabularyEntry.update({
        where: { id: target.entryId },
        data: { status: 'PUBLISHED' },
      });
      await f.service.client.vocabularySense.update({
        where: { id: target.senseId },
        data: { status: 'PUBLISHED' },
      });
      const before = await snapshot(f);
      const transient = data<View>(
        await post(f, 'lookup', lookupBody(target)).expect(200),
      );
      assert.equal(transient.comparison.entry.status, 'PUBLISHED');
      assert.deepEqual(await snapshot(f), before);
      const durable = data<View>(
        await post(
          f,
          'lookup',
          lookupBody({ ...target, topicId: topic.id }),
        ).expect(200),
      );
      assert.equal(typeof durable.id, 'string');
      const beforeApply = await snapshot(f);
      const rejected = await post(
        f,
        `${durable.id}/decide`,
        decision(durable),
      ).expect(409);
      assert.equal(error(rejected).code, 'DRAFT_REQUIRED');
      assert.deepEqual(await snapshot(f), beforeApply);
    }, true);
  });

  void it('rejects invalid IDs, foreign senses, explicit missing topics, invented fields, provider and unauthorized users before upstream', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const target = await word(f);
        const other = await f.createEntry('other');
        const foreign = await f.createSense(other.id);
        const before = await snapshot(f);
        for (const [t, status] of [
          [{ ...target, topicId: '' }, 400],
          [{ ...target, topicId: 'bad/id' }, 400],
          [{ ...target, topicId: 7 }, 400],
          [{ ...target, topicId: 'missing-topic' }, 404],
          [{ ...target, entryId: 'missing-entry' }, 404],
          [{ ...target, senseId: 'missing-sense' }, 404],
          [{ ...target, senseId: foreign.id }, 404],
          [{ ...target, senseId: null }, 400],
          [{ ...target, entryId: null }, 400],
        ] as const) {
          const response = await post(
            f,
            'lookup',
            lookupBody(t, 'free_dictionary'),
          ).expect(status);
          assert.equal(
            error(response).code,
            status === 400 ? 'VALIDATION_ERROR' : 'NOT_FOUND',
          );
          assert.equal(
            (response.body as { requestId: string }).requestId,
            response.headers['x-request-id'],
          );
          if (status === 400) assert(error(response).details.length > 0);
        }
        for (const role of ['ANONYMOUS', 'STUDENT', 'TEACHER'])
          await post(f, 'lookup', lookupBody(target), role).expect(
            role === 'ANONYMOUS' ? 401 : 403,
          );
        await post(f, 'lookup', lookupBody(target, 'invalid-provider')).expect(
          400,
        );
        await post(f, 'lookup', lookupBody(target, 'EVP')).expect(403);
        await post(f, 'lookup', {
          ...lookupBody(target),
          headword: 'forged',
          status: 'ACCEPTED',
        }).expect(400);
        assert.equal(upstream.calls.length, 0);
        assert.deepEqual(await snapshot(f), before);
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });

  void it('returns no-match and provider-failure outcomes as transient data without writing candidates/audit', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const target = await word(f);
        const before = await snapshot(f);
        for (const [status, value, expectedStatus, code] of [
          [404, { message: 'No fixture match' }, 'NO_MATCH', null],
          [
            503,
            { message: 'Private fixture error' },
            'FAILED',
            'PROVIDER_UNAVAILABLE',
          ],
          [200, { unsupported: true }, 'FAILED', 'PROVIDER_MALFORMED'],
        ] as const) {
          upstream.handler = () =>
            Promise.resolve(dictionaryJson(value, status));
          const v = data<View>(
            await post(
              f,
              'lookup',
              lookupBody(target, 'free_dictionary'),
            ).expect(200),
          );
          assert.equal(v.id, null);
          assert.equal(v.status, expectedStatus);
          assert.equal(v.failureCode, code);
          assert.deepEqual(v.candidates, []);
          assert(!JSON.stringify(v).includes('Private fixture error'));
        }
        assert.deepEqual(await snapshot(f), before);
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });

  void it('keeps provider/license/feature gates before topicless upstream or any writes', async () => {
    for (const [flags, provider, status, code] of [
      [
        { ENRICHMENT_ENABLED: 'false' },
        'free_dictionary',
        503,
        'ENRICHMENT_DISABLED',
      ],
      [
        { VOCAB_DICTIONARY_LIVE_ENABLED: 'false' },
        'free_dictionary',
        503,
        'LIVE_LOOKUP_DISABLED',
      ],
      [
        { VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'false' },
        'free_dictionary',
        403,
        'LICENSE_NOT_APPROVED',
      ],
      [
        { VOCAB_OXFORD_APP_ID: '', VOCAB_OXFORD_APP_KEY: '' },
        'oxford',
        503,
        'MISSING_CREDENTIALS',
      ],
    ] as const) {
      const upstream = new ScriptedDictionaryFetch();
      await adminFixture(
        async (f) => {
          const target = await word(f);
          const before = await snapshot(f);
          const response = await post(
            f,
            'lookup',
            lookupBody(target, provider),
          ).expect(status);
          assert.equal(error(response).code, code);
          assert.equal(upstream.calls.length, 0);
          assert.deepEqual(await snapshot(f), before);
        },
        true,
        { ...dictionaryTestConfig(), ...flags },
        upstream,
      );
    }
  });

  void it('retains old draft apply, CEFR/membership checks, provenance and exact idempotent receipt without linking anything new', async () => {
    await adminFixture(async (f) => {
      const target = await word(f);
      const topic = await f.createTopic('05c-draft');
      assert.equal(
        (
          await f.call('post', `admin/topics/${topic.id}/vocabulary`, {
            vocabularySenseId: target.senseId,
            displayOrder: 0,
          })
        ).status,
        201,
      );
      const links = await f.service.client.topicVocabulary.findMany();
      const durableRequest = lookupBody({ ...target, topicId: topic.id });
      const v = data<View>(await post(f, 'lookup', durableRequest).expect(200));
      const beforeKeyReuse = await snapshot(f);
      const reusedKey = await post(f, 'lookup', {
        ...durableRequest,
        target,
      }).expect(409);
      assert.equal(error(reusedKey).code, 'IDEMPOTENCY_CONFLICT');
      assert.deepEqual(await snapshot(f), beforeKeyReuse);
      const body = {
        ...decision(v),
        action: 'EDIT',
        fields: ['definitionEn', 'cefrLevel'],
        confirmCefr: true,
        edits: [
          {
            field: 'cefrLevel',
            value: 'A1',
            evidence: 'Synthetic sense review fixture',
          },
        ],
      };
      const before = await snapshot(f);
      const mismatch = await post(f, `${v.id}/decide`, {
        ...body,
        key: randomUUID(),
        edits: [{ ...body.edits[0], value: 'A2' }],
      }).expect(400);
      assert(
        error(mismatch).details.some(
          (detail) =>
            detail.field === 'cefrLevel' &&
            detail.codes.includes('levelMismatch'),
        ),
      );
      assert.deepEqual(await snapshot(f), before);
      const accepted = await post(f, `${v.id}/decide`, body).expect(200);
      const after = await snapshot(f);
      assert.deepEqual(
        data<unknown>(await post(f, `${v.id}/decide`, body).expect(200)),
        data<unknown>(accepted),
      );
      await post(f, `${v.id}/decide`, {
        ...body,
        fields: ['cefrLevel'],
      }).expect(409);
      assert.deepEqual(await snapshot(f), after);
      assert.deepEqual(
        await f.service.client.topicVocabulary.findMany(),
        links,
      );
      assert.equal(await f.service.client.enrichmentDecision.count(), 1);
      const sense = await f.service.client.vocabularySense.findUniqueOrThrow({
        where: { id: target.senseId },
      });
      assert.equal(sense.cefrLevel, 'A1');
      assert.equal(sense.status, 'DRAFT');
      assert(sense.definitionEn?.startsWith('Synthetic'));
      const receipt =
        await f.service.client.enrichmentDecision.findFirstOrThrow();
      assert(JSON.stringify(receipt.provenance).includes('manual_review'));
      assert(
        JSON.stringify(receipt.provenance).includes('SYNTHETIC_TEST_ONLY'),
      );
    }, true);
  });
});

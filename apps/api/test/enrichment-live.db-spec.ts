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
import { EnrichmentSettings } from '../src/enrichment/enrichment.settings';
import type { Candidate } from '../src/enrichment/enrichment.types';
import type { EnrichmentDecisionDto } from '../src/enrichment/enrichment.dto';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface View {
  id: string;
  revision: number;
  targetHash: string;
  status: string;
  mode: string;
  candidates: Candidate[];
  transient: boolean;
  licenseStatus: string;
  applyAllowed: boolean;
  failureCode: string | null;
}
const body = <T>(r: request.Response): T => (r.body as { data: T }).data;
const post = (f: Fixture, path: string, payload: object, role = 'ADMIN') =>
  request(f.app.getHttpServer())
    .post('/api/v1/admin/enrichments/' + path)
    .set('Origin', 'http://localhost:3000')
    .set('Authorization', 'Bearer ' + f.principals.get(role)!)
    .send(payload);
async function target(f: Fixture) {
  const topic = await f.createTopic(),
    entry = await f.createEntry('live-test-fixture'),
    sense = await f.createSense(entry.id);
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
const decision = (
  v: View,
  extra: Partial<EnrichmentDecisionDto> = {},
): EnrichmentDecisionDto => ({
  key: randomUUID(),
  action: 'ACCEPT',
  candidateId: v.candidates[0]?.id,
  expectedRevision: v.revision,
  expectedTargetHash: v.targetHash,
  fields: ['definitionEn'],
  overwriteFields: [],
  confirmSourceRights: true,
  ...extra,
});
async function lookup(
  f: Fixture,
  t: Awaited<ReturnType<typeof target>>,
  provider = 'free_dictionary',
  key = randomUUID(),
) {
  const r = await post(f, 'lookup', { key, target: t, provider });
  assert.equal(r.status, 200);
  assert.match(r.headers['cache-control'], /no-store/);
  return body<View>(r);
}
void describe('live-adapter HTTP + isolated DB with intercepted upstream; no live traffic', () => {
  void it('domain target 404 occurs before provider/ledger writes, while the same route accepts a valid target', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f);
        const unlinkedTopic = await f.createTopic('unlinked');
        const otherEntry = await f.createEntry('other');
        const otherSense = await f.createSense(otherEntry.id);
        for (const invalidTarget of [
          { ...t, topicId: 'topic-1' },
          { ...t, entryId: 'missing-entry' },
          { ...t, topicId: unlinkedTopic.id },
          { ...t, senseId: otherSense.id },
        ]) {
          const r = await post(f, 'lookup', {
            key: randomUUID(),
            target: invalidTarget,
            provider: 'free_dictionary',
          });
          assert.equal(r.status, 404);
          assert.equal(
            (r.body as { error: { code: string } }).error.code,
            'NOT_FOUND',
          );
          assert.equal(
            (r.body as { requestId: string }).requestId,
            r.headers['x-request-id'],
          );
          assert.equal(upstream.calls.length, 0);
          assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
          assert.equal(
            await f.service.client.auditLog.count({
              where: { action: 'content.enrichment.lookup' },
            }),
            0,
          );
        }
        const v = await lookup(f, t, 'FREE_DICTIONARY');
        assert.equal(v.status, 'CANDIDATES_AVAILABLE');
        assert.equal(upstream.calls.length, 1);
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('apple/bank mapping and an upstream no-match use HTTP 200, never a local route 404', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f);
        for (const word of ['apple', 'bank', 'zznonexistentfixture']) {
          // Only fixture-owned DRAFT data is changed, on the verified isolated DB.
          assert.equal(
            (
              await f.call('patch', `admin/vocabulary-entries/${t.entryId}`, {
                headword: word,
              })
            ).status,
            200,
          );
          upstream.handler = (url) => {
            assert.equal(url.pathname, `/api/v2/entries/en/${word}`);
            return Promise.resolve(
              word === 'zznonexistentfixture'
                ? dictionaryJson({ message: 'No fixture entry' }, 404)
                : dictionaryJson([{ ...freeDictionaryFixture[0], word }]),
            );
          };
          const count = upstream.calls.length;
          const v = await lookup(f, t);
          assert.equal(upstream.calls.length, count + 1);
          assert.equal(
            v.status,
            word === 'zznonexistentfixture'
              ? 'NO_MATCH'
              : 'CANDIDATES_AVAILABLE',
          );
          assert.equal(v.failureCode, null);
          if (word === 'zznonexistentfixture')
            assert.deepEqual(v.candidates, []);
          else {
            assert.equal(v.candidates[0].values.headword, word);
            assert.equal(v.candidates[0].values.cefrLevel, undefined);
          }
        }
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('timeout/429/5xx are FAILED lookup results with safe codes, not 404', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f);
        for (const [status, code] of [
          [429, 'PROVIDER_RATE_LIMIT'],
          [503, 'PROVIDER_UNAVAILABLE'],
          [0, 'PROVIDER_TIMEOUT'],
        ] as const) {
          upstream.handler = (_url, options) =>
            status
              ? Promise.resolve(
                  dictionaryJson(
                    { message: 'Private fixture upstream failure' },
                    status,
                  ),
                )
              : new Promise((_resolve, reject) => {
                  options.signal?.addEventListener(
                    'abort',
                    () => reject(new Error('Private fixture timeout')),
                    { once: true },
                  );
                });
          const count = upstream.calls.length;
          const v = await lookup(f, t);
          assert.equal(v.status, 'FAILED');
          assert.equal(v.failureCode, code);
          assert.deepEqual(v.candidates, []);
          const attempts = upstream.calls.length - count;
          // Timeout may retain the slot while the cancelled HTTP promise settles;
          // the runner deliberately avoids retrying abandoned work in that case.
          if (status) assert.equal(attempts, 3);
          else assert(attempts >= 1 && attempts <= 3);
          assert(!JSON.stringify(v).includes('Private fixture'));
        }
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('disabled/live OFF/missing credentials/license gates return explicit errors before any upstream or ledger write', async () => {
    const cases = [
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
        { VOCAB_OXFORD_APP_ID: '', VOCAB_OXFORD_APP_KEY: '' },
        'oxford',
        503,
        'MISSING_CREDENTIALS',
      ],
      [
        { VOCAB_CAMBRIDGE_DICTIONARY_CODE: '' },
        'cambridge',
        503,
        'NOT_CONFIGURED',
      ],
      [
        { VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'false' },
        'free_dictionary',
        403,
        'LICENSE_NOT_APPROVED',
      ],
    ] as const;
    for (const [overrides, provider, status, code] of cases) {
      const upstream = new ScriptedDictionaryFetch();
      await adminFixture(
        async (f) => {
          const r = await post(f, 'lookup', {
            key: randomUUID(),
            target: { topicId: 'unused', entryId: 'unused' },
            provider,
          });
          assert.equal(r.status, status);
          assert.equal(
            (r.body as { error: { code: string } }).error.code,
            code,
          );
          assert.equal(upstream.calls.length, 0);
          assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
        },
        true,
        { ...dictionaryTestConfig(), ...overrides },
        upstream,
      );
    }
  });
  void it('transient lookup returns real adapter mapping but stores no provider text and blocks every apply variant', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f),
          key = randomUUID(),
          v = await lookup(f, t, 'free_dictionary', key);
        assert.equal(v.mode, 'LIVE');
        assert.equal(v.licenseStatus, 'LOOKUP_ONLY');
        assert.equal(v.transient, true);
        assert.equal(v.applyAllowed, false);
        assert.equal(v.candidates.length, 3);
        const stored =
          await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
            where: { id: v.id },
          });
        assert.equal(stored.candidates, null);
        assert(
          !JSON.stringify(stored).includes(
            freeDictionaryFixture[0].meanings[0].definitions[0].definition,
          ),
        );
        const refreshed = body<View>(
          await f.call('get', `admin/enrichments/${v.id}`),
        );
        assert.deepEqual(refreshed.candidates, []);
        const replay = await lookup(f, t, 'FREE_DICTIONARY', key);
        assert.deepEqual(replay.candidates, []);
        assert.equal(upstream.calls.length, 1);
        const accept = await post(f, `${v.id}/decide`, decision(v));
        assert.equal(accept.status, 403);
        assert.equal(
          (accept.body as { error: { code: string } }).error.code,
          'APPLY_NOT_ALLOWED',
        );
        const bypass = await post(
          f,
          `${v.id}/decide`,
          decision(v, {
            action: 'EDIT',
            confirmIndependentAuthoring: true,
            edits: [
              {
                field: 'definitionEn',
                value: 'A client cannot launder provider text through an edit.',
                evidence: 'Synthetic claim',
              },
            ],
          }),
        );
        assert.equal(bypass.status, 403);
        const injected = await post(f, `${v.id}/decide`, {
          ...decision(v),
          licenseApproved: true,
        });
        assert.equal(injected.status, 400);
        assert.equal(
          (
            await f.service.client.vocabularySense.findUniqueOrThrow({
              where: { id: t.senseId },
            })
          ).definitionEn,
          null,
        );
        const rejected = await post(
          f,
          `${v.id}/decide`,
          decision(v, { action: 'REJECT', candidateId: undefined, fields: [] }),
        );
        assert.equal(rejected.status, 200);
        assert.equal(
          await f.service.client.enrichmentDecision.count({
            where: { suggestionId: v.id },
          }),
          1,
        );
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('independent manual authoring uses the same review/audit/atomic apply and durable concurrency receipt', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f),
          v = await lookup(f, t, 'manual');
        assert.equal(upstream.calls.length, 0);
        assert.equal(v.mode, 'MANUAL');
        assert.deepEqual(v.candidates[0].values, {});
        const dto = decision(v, {
          action: 'EDIT',
          candidateId: 'manual',
          fields: ['definitionEn', 'cefrLevel'],
          confirmCefr: true,
          edits: [
            {
              field: 'definitionEn',
              value:
                'An independently authored admin fixture, unrelated to dictionary output.',
              evidence: 'Authored independently for this test',
            },
            {
              field: 'cefrLevel',
              value: 'A1',
              evidence: 'Manual sense review, no provider evidence claimed',
            },
          ],
        });
        assert.equal((await post(f, `${v.id}/decide`, dto)).status, 400);
        dto.confirmIndependentAuthoring = true;
        const applied = await Promise.all([
          post(f, `${v.id}/decide`, dto),
          post(f, `${v.id}/decide`, dto),
        ]);
        assert(applied.every((r) => r.status === 200));
        assert.deepEqual(body(applied[0]), body(applied[1]));
        const entry = await f.service.client.vocabularyEntry.findUniqueOrThrow({
            where: { id: t.entryId },
          }),
          sense = await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: t.senseId },
          }),
          topic = await f.service.client.topic.findUniqueOrThrow({
            where: { id: t.topicId },
          });
        assert.equal(entry.syntheticOnly, false);
        assert.equal(entry.status, 'DRAFT');
        assert.equal(sense.status, 'DRAFT');
        assert.equal(topic.status, 'DRAFT');
        assert.equal(topic.publishedAt, null);
        assert.equal(await f.service.client.learningSession.count(), 0);
        const receipt =
          await f.service.client.enrichmentDecision.findFirstOrThrow({
            where: { suggestionId: v.id },
          });
        const sources = receipt.provenance as Record<
          string,
          { provider: string; kind: string; dataset: string }
        >;
        assert.equal(sources.cefrLevel.provider, 'MANUAL');
        assert.equal(sources.cefrLevel.kind, 'manual_review');
        assert.equal(
          sources.definitionEn.dataset,
          'admin-independent-authoring',
        );
        assert.equal(
          await f.service.client.auditLog.count({
            where: { targetId: v.id, action: 'content.enrichment.decide' },
          }),
          1,
        );
        assert.equal(
          (await post(f, `${v.id}/decide`, { ...dto, expectedRevision: 99 }))
            .status,
          409,
        );
      },
      true,
      { VOCAB_DICTIONARY_LIVE_ENABLED: 'false' },
      upstream,
    );
  });
  void it('only explicit server-side persistence/distribution/commercial approval allows provider apply, and revocation prunes review text', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f),
          v = await lookup(f, t);
        assert.equal(v.licenseStatus, 'APPROVED_FOR_PERSISTENCE');
        assert.equal(v.transient, false);
        assert.equal(v.applyAllowed, true);
        assert(
          Array.isArray(
            (
              await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
                where: { id: v.id },
              })
            ).candidates,
          ),
        );
        assert.equal(
          (await post(f, `${v.id}/decide`, decision(v))).status,
          200,
        );
        const applied =
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: t.senseId },
          });
        assert.equal(applied.definitionEn, v.candidates[0].values.definitionEn);
        assert.equal(applied.status, 'DRAFT');
        const next = await lookup(f, t);
        const config = f.app.get(EnrichmentSettings).config;
        config.licenses.FREE_DICTIONARY.persistenceApproved = false;
        const revoked = body<View>(
          await f.call('get', `admin/enrichments/${next.id}`),
        );
        assert.deepEqual(revoked.candidates, []);
        assert.equal(revoked.applyAllowed, false);
        assert.equal(
          (
            await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
              where: { id: next.id },
            })
          ).candidates,
          null,
        );
        assert.equal(
          (await post(f, `${next.id}/decide`, decision(next))).status,
          403,
        );
      },
      true,
      dictionaryTestConfig(true),
      upstream,
    );
  });
  void it('capabilities/config/auth stay secret-free and block before upstream', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const t = await target(f);
        const forbidden = await post(
          f,
          'lookup',
          { key: randomUUID(), target: t, provider: 'free_dictionary' },
          'STUDENT',
        );
        assert.equal(forbidden.status, 403);
        assert.equal(upstream.calls.length, 0);
        const cap = await f.call('get', 'admin/enrichments/capabilities');
        assert.equal(cap.status, 200);
        const serialized = JSON.stringify(cap.body);
        assert(!serialized.includes('test-only-secret-not-real'));
        assert(!serialized.includes('test-only-access-not-real'));
        const providers = body<{
          providers: {
            id: string;
            requiredEnvVarNames: string[];
            lookupAllowed: boolean;
            applyAllowed: boolean;
          }[];
        }>(cap).providers;
        assert(
          providers
            .find((p) => p.id === 'oxford')
            ?.requiredEnvVarNames.includes('VOCAB_OXFORD_APP_KEY'),
        );
        assert.equal(
          providers.find((p) => p.id === 'free_dictionary')?.lookupAllowed,
          true,
        );
        assert.equal(
          providers.find((p) => p.id === 'free_dictionary')?.applyAllowed,
          false,
        );
        assert.equal(
          (
            await post(f, 'lookup', {
              key: randomUUID(),
              target: t,
              provider: 'free_dictionary',
              url: 'https://evil.example.test/',
            })
          ).status,
          400,
        );
        assert.equal(upstream.calls.length, 0);
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('upstream errors persist safe metadata only; no fallback or leaked upstream text', async () => {
    const upstream = new ScriptedDictionaryFetch();
    upstream.handler = () =>
      Promise.resolve(
        dictionaryJson({ error: 'private upstream response' }, 429),
      );
    await adminFixture(
      async (f) => {
        const t = await target(f),
          v = await lookup(f, t);
        assert.equal(v.status, 'FAILED');
        assert.equal(v.failureCode, 'PROVIDER_RATE_LIMIT');
        assert.equal(upstream.calls.length, 3);
        assert.deepEqual(v.candidates, []);
        assert.equal(
          (
            await f.service.client.enrichmentSuggestion.findUniqueOrThrow({
              where: { id: v.id },
            })
          ).candidates,
          null,
        );
        assert(!JSON.stringify(v).includes('private upstream response'));
        const cap = await f.call('get', 'admin/enrichments/capabilities');
        assert.equal(
          body<{
            providers: {
              id: string;
              lastObservation: { reasonCode: string } | null;
            }[];
          }>(cap).providers.find((p) => p.id === 'free_dictionary')
            ?.lastObservation?.reasonCode,
          'PROVIDER_RATE_LIMIT',
        );
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
});

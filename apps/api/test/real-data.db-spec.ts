import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adminFixture } from './support/admin-fixture';
import type { Candidate } from '../src/enrichment/enrichment.types';
import { randomUUID } from 'node:crypto';
import {
  dictionaryTestConfig,
  dictionaryJson,
  freeDictionaryFixture,
  ScriptedDictionaryFetch,
} from './support/dictionary-fixtures';

interface ListBody {
  data: { id: string; headword?: string }[];
  meta: { total: number; totalPages: number };
}
interface LookupView {
  status: string;
  integrationState: string;
  lookupSucceeded: boolean | null;
  failureCode: string | null;
  candidates: Candidate[];
}
const lookupView = (response: { body: unknown }): LookupView =>
  (response.body as { data: LookupView }).data;
void describe('05E real Nest/Prisma lists: empty is not fixture data', () => {
  void it('distinguishes real adapter empty/failure/data outcomes without invented suggestions or media', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const entry = await f.createEntry('provider-outcomes');
        const lookup = () =>
          f.call('post', 'admin/enrichments/lookup', {
            key: randomUUID(),
            provider: 'FREE_DICTIONARY',
            target: { entryId: entry.id },
          });
        upstream.handler = () => Promise.resolve(dictionaryJson([]));
        const empty = await lookup();
        assert.equal(empty.status, 200);
        assert.equal(lookupView(empty).status, 'NO_MATCH');
        assert.equal(lookupView(empty).integrationState, 'EMPTY');
        assert.equal(lookupView(empty).lookupSucceeded, true);
        assert.deepEqual(lookupView(empty).candidates, []);
        upstream.handler = () => Promise.resolve(dictionaryJson({}, 503));
        const failed = await lookup();
        assert.equal(failed.status, 200);
        assert.equal(lookupView(failed).status, 'FAILED');
        assert.equal(lookupView(failed).lookupSucceeded, false);
        assert.equal(lookupView(failed).integrationState, 'UNAVAILABLE');
        assert.equal(lookupView(failed).failureCode, 'PROVIDER_UNAVAILABLE');
        assert.deepEqual(lookupView(failed).candidates, []);
        upstream.handler = () =>
          Promise.resolve(dictionaryJson(freeDictionaryFixture));
        const matched = await lookup();
        assert.equal(matched.status, 200);
        assert.equal(lookupView(matched).lookupSucceeded, true);
        assert.equal(lookupView(matched).integrationState, 'READY');
        const candidate = lookupView(matched).candidates[0] as {
          review: string;
          provenance: {
            definitionEn: {
              provider: string;
              rights: { verification: string };
            };
          };
        };
        assert.equal(candidate.review, 'NEEDS_REVIEW');
        assert.equal(
          candidate.provenance.definitionEn.provider,
          'FREE_DICTIONARY',
        );
        assert.equal(
          candidate.provenance.definitionEn.rights.verification,
          'APPROVED_FOR_LOOKUP',
        );
        assert.equal(await f.service.client.enrichmentSuggestion.count(), 0); // topicless, lookup-only
        assert.equal(await f.service.client.mediaAsset.count(), 0);
        assert.equal(
          await f.service.client.mediaEnrichmentOperation.count(),
          0,
        );
      },
      true,
      dictionaryTestConfig(),
      upstream,
    );
  });
  void it('refuses unlicensed provider lookup before any external call or suggestion reservation', async () => {
    const upstream = new ScriptedDictionaryFetch();
    await adminFixture(
      async (f) => {
        const entry = await f.createEntry('license-denied');
        const r = await f.call('post', 'admin/enrichments/lookup', {
          key: randomUUID(),
          provider: 'FREE_DICTIONARY',
          target: { entryId: entry.id },
        });
        assert.equal(r.status, 403);
        assert.equal(
          (r.body as { error: { code: string } }).error.code,
          'LICENSE_NOT_APPROVED',
        );
        assert.equal(upstream.calls.length, 0);
        assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
        assert.equal(await f.service.client.mediaAsset.count(), 0);
      },
      true,
      {
        ...dictionaryTestConfig(),
        VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'false',
      },
      upstream,
    );
  });
  void it('returns exact empty lists/counts then preserves a real DB word matching an example', async () => {
    await adminFixture(async (f) => {
      for (const route of [
        'admin/topics',
        'admin/vocabulary-entries',
        'admin/media-assets',
      ]) {
        const r = await f.call('get', route);
        assert.equal(r.status, 200);
        const body = r.body as ListBody;
        assert.deepEqual(body.data, []);
        assert.equal(body.meta.total, 0);
        assert.equal(body.meta.totalPages, 0);
      }
      const created = await f.call('post', 'admin/vocabulary-entries', {
        headword: 'bank',
      });
      assert.equal(created.status, 201);
      const list = await f.call('get', 'admin/vocabulary-entries');
      const body = list.body as ListBody;
      assert.equal(body.meta.total, 1);
      assert.equal(body.data.length, 1);
      assert.equal(body.data[0].headword, 'bank');
      assert.equal(await f.service.client.enrichmentSuggestion.count(), 0);
      assert.equal(await f.service.client.mediaAsset.count(), 0);
      assert.equal(await f.service.client.mediaEnrichmentOperation.count(), 0);
    });
  });
});

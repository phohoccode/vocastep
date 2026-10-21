import { ConfigService } from '@nestjs/config';
import { DictionaryHttp } from './dictionary-http';
import { EnrichmentSettings } from './enrichment.settings';
import {
  FreeDictionaryProvider,
  OxfordProvider,
  CambridgeProvider,
} from './live-adapters';
import { ProviderRunner } from './provider.runner';
import { cambridgeSenses, plainText } from './provider-text';
import {
  dictionaryTestConfig,
  dictionaryJson,
  freeDictionaryFixture,
  ScriptedDictionaryFetch,
} from '../../test/support/dictionary-fixtures';

function fixture(overrides: Record<string, unknown> = {}) {
  const settings = new EnrichmentSettings(
      new ConfigService({ ...dictionaryTestConfig(), ...overrides }),
    ),
    fetch = new ScriptedDictionaryFetch(),
    http = new DictionaryHttp(settings, fetch);
  return {
    settings,
    fetch,
    http,
    free: new FreeDictionaryProvider(settings, http),
    oxford: new OxfordProvider(settings, http),
    cambridge: new CambridgeProvider(settings, http),
    runner: new ProviderRunner(),
  };
}
describe('real HTTP adapters using intercepted transport; zero live traffic', () => {
  it('rejects normalized dot-segment routes before outbound', async () => {
    const f = fixture();
    await expect(
      f.free.lookup('..', new AbortController().signal),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_APPROVED' });
    expect(f.fetch.calls).toHaveLength(0);
  });
  it('Cambridge returns no-match for 404 search after validating its dataset', async () => {
    const f = fixture();
    f.fetch.handler = (url) =>
      Promise.resolve(
        url.pathname.endsWith('/dictionaries')
          ? dictionaryJson([{ dictionaryCode: 'fixture-dataset' }])
          : dictionaryJson({ errorCode: 'NoResults' }, 404),
      );
    expect(await f.runner.run(f.cambridge, 'unknown-fixture')).toEqual([]);
    expect(f.fetch.calls).toHaveLength(2);
  });
  it('Free Dictionary encodes input, maps every POS/sense and IPA text, never follows audio', async () => {
    const f = fixture();
    const result = await f.runner.run(f.free, 'fixture word/with?query', 100);
    expect(result).toHaveLength(3);
    expect(result.map((c) => c.values.partOfSpeech)).toEqual([
      'noun',
      'noun',
      'verb',
    ]);
    expect(result[0].values.ipa).toBe('/test/');
    expect(result[0].unavailable).toEqual(
      expect.arrayContaining(['meaningVi', 'cefrLevel']),
    );
    expect(result[0].provenance.definitionEn).toMatchObject({
      provider: 'FREE_DICTIONARY',
      mode: 'live',
      rights: {
        display: true,
        persist: false,
        verification: 'APPROVED_FOR_LOOKUP',
      },
    });
    expect(f.fetch.calls).toHaveLength(1);
    expect(f.fetch.calls[0].url.href).toContain(
      'fixture%20word%2Fwith%3Fquery',
    );
    expect(f.fetch.calls[0].options).toMatchObject({
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
  });
  it('handles Free Dictionary partial fields, no match and does not guess VI/CEFR from extra labels', async () => {
    const f = fixture();
    f.fetch.handler = () =>
      Promise.resolve(
        dictionaryJson([
          {
            word: 'fixture',
            meanings: [
              {
                definitions: [
                  {
                    definition: 'Test only',
                    cefr: 'C2',
                    translation: 'unapproved',
                  },
                ],
              },
            ],
          },
        ]),
      );
    const r = await f.runner.run(f.free, 'fixture');
    expect(r[0].values).toEqual({
      headword: 'fixture',
      definitionEn: 'Test only',
    });
    f.fetch.handler = () =>
      Promise.resolve(dictionaryJson({ message: 'not found' }, 404));
    expect(await f.runner.run(f.free, 'fixture')).toEqual([]);
  });
  it.each([
    { ENRICHMENT_ENABLED: 'false' },
    { VOCAB_DICTIONARY_LIVE_ENABLED: 'false' },
    { VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'false' },
    { NODE_ENV: 'production' },
  ])('gates direct adapter calls before outbound %p', async (overrides) => {
    const f = fixture(overrides);
    await expect(
      f.free.lookup('fixture', new AbortController().signal),
    ).rejects.toBeDefined();
    expect(f.fetch.calls).toHaveLength(0);
  });
  it('Oxford uses backend auth headers and maps nested senses without inventing evidence', async () => {
    const f = fixture();
    const entry = {
      pronunciations: [{ phoneticNotation: 'IPA', phoneticSpelling: '/test/' }],
      senses: [
        {
          id: 'sense-a',
          definitions: ['Self-authored Oxford-shaped fixture.'],
          examples: [{ text: 'Synthetic example only.' }],
          subsenses: [{ id: 'sense-b', definitions: ['Second fixture.'] }],
        },
      ],
    };
    f.fetch.handler = () =>
      Promise.resolve(
        dictionaryJson({
          results: [
            {
              id: 'fixture',
              word: 'fixture',
              lexicalEntries: [
                {
                  text: 'fixture',
                  lexicalCategory: { id: 'noun', text: 'Noun' },
                  entries: [entry],
                },
              ],
            },
          ],
        }),
      );
    const result = await f.runner.run(f.oxford, 'Fixture Word');
    expect(result).toHaveLength(2);
    expect(result[0].values.ipa).toBe('/test/');
    expect(result[1].providerSenseId).toContain('sense-b');
    expect(f.fetch.calls[0].url.href).toBe(
      'https://od-api.oxforddictionaries.com/api/v2/entries/en-gb/fixture%20word',
    );
    expect(f.fetch.calls[0].options.headers).toMatchObject({
      app_id: 'test-only-id',
      app_key: 'test-only-secret-not-real',
    });
    expect(JSON.stringify(result)).not.toContain('test-only-secret-not-real');
    expect(result[0].values.cefrLevel).toBeUndefined();
  });
  it('Cambridge validates configured dataset with API discovery, searches multiple entries, parses plain sense text', async () => {
    const f = fixture();
    f.fetch.handler = (url) =>
      Promise.resolve(
        dictionaryJson(
          url.pathname.endsWith('/dictionaries')
            ? [{ dictionaryCode: 'fixture-dataset' }]
            : url.pathname.endsWith('/search')
              ? {
                  dictionaryCode: 'fixture-dataset',
                  results: [
                    { entryId: 'fixture-one', entryLabel: 'fixture' },
                    { entryId: 'fixture-two', entryLabel: 'fixture' },
                  ],
                }
              : {
                  dictionaryCode: 'fixture-dataset',
                  entryId: url.pathname.split('/').at(-1),
                  entryLabel: 'fixture',
                  entryContent:
                    '<entry><sense><pos>noun</pos><ipa>/test/</ipa><def>A <b>self-authored</b> fixture.</def><example>Test example.</example></sense><sense><pos>verb</pos><def>A second fixture.</def></sense><script>privateEvil()</script></entry>',
                },
        ),
      );
    const r = await f.runner.run(f.cambridge, 'fixture word');
    expect(r).toHaveLength(4);
    expect(r[0].values.definitionEn).toBe('A self-authored fixture.');
    expect(r[1].values.partOfSpeech).toBe('verb');
    expect(f.fetch.calls).toHaveLength(4);
    expect(
      f.fetch.calls.every(
        (c) =>
          c.options.headers &&
          (c.options.headers as Record<string, string>).accessKey ===
            'test-only-access-not-real',
      ),
    ).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(
      /privateEvil|<script|test-only-access-not-real/,
    );
    expect(
      r.every(
        (c) =>
          c.values.cefrLevel === undefined && c.values.meaningVi === undefined,
      ),
    ).toBe(true);
  });
  it('Cambridge cannot select arbitrary entry URLs/datasets returned by the upstream', async () => {
    const f = fixture();
    f.fetch.handler = () =>
      Promise.resolve(dictionaryJson([{ dictionaryCode: 'another-dataset' }]));
    await expect(f.runner.run(f.cambridge, 'fixture')).rejects.toMatchObject({
      code: 'PROVIDER_PLAN_RESTRICTED',
    });
    expect(f.fetch.calls).toHaveLength(1);
  });
  it.each([
    [401, 'PROVIDER_ACCESS_DENIED'],
    [403, 'PROVIDER_ACCESS_DENIED'],
    [429, 'PROVIDER_RATE_LIMIT'],
    [500, 'PROVIDER_UNAVAILABLE'],
  ] as const)(
    'handles upstream %s safely with bounded retry',
    async (status, code) => {
      const f = fixture();
      f.fetch.handler = () =>
        Promise.resolve(dictionaryJson({ secret: 'must-not-leak' }, status));
      await expect(f.runner.run(f.free, 'fixture')).rejects.toMatchObject({
        code,
      });
      expect(f.fetch.calls).toHaveLength(status >= 429 ? 3 : 1);
    },
  );
  it('reports Oxford plan restrictions, missing keys and license separately without fallback', async () => {
    const noKeys = fixture({
      VOCAB_OXFORD_APP_ID: '',
      VOCAB_OXFORD_APP_KEY: '',
    });
    await expect(
      noKeys.oxford.lookup('fixture', new AbortController().signal),
    ).rejects.toMatchObject({ code: 'MISSING_CREDENTIALS' });
    expect(noKeys.fetch.calls).toHaveLength(0);
    const f = fixture();
    f.fetch.handler = () => Promise.resolve(dictionaryJson({}, 403));
    await expect(f.runner.run(f.oxford, 'fixture')).rejects.toMatchObject({
      code: 'PROVIDER_PLAN_RESTRICTED',
    });
    expect(f.fetch.calls).toHaveLength(1);
  });
  it.each([
    new Response('not json', {
      headers: { 'Content-Type': 'application/json' },
    }),
    dictionaryJson({ changedShape: true }),
    new Response('<html>error</html>', {
      headers: { 'Content-Type': 'text/html' },
    }),
  ])('rejects malformed JSON, shape and content type', async (response) => {
    const f = fixture();
    const bytes = await response.text();
    f.fetch.handler = () =>
      Promise.resolve(
        new Response(bytes, {
          headers: response.headers,
          status: response.status,
        }),
      );
    await expect(f.runner.run(f.free, 'fixture')).rejects.toMatchObject({
      code: 'PROVIDER_MALFORMED',
    });
    expect(f.fetch.calls).toHaveLength(1);
  });
  it('bounds body bytes and transport quotas, preserves timeout/cancellation and redacts network exceptions', async () => {
    const f = fixture();
    f.fetch.handler = () => Promise.resolve(dictionaryJson('x'.repeat(262145)));
    await expect(f.runner.run(f.free, 'fixture')).rejects.toMatchObject({
      code: 'PROVIDER_MALFORMED',
    });
    f.fetch.handler = (_url, options) =>
      new Promise((_resolve, reject) =>
        options.signal?.addEventListener(
          'abort',
          () => reject(new Error('key=secret')),
          { once: true },
        ),
      );
    await expect(f.runner.run(f.free, 'fixture', 5)).rejects.toMatchObject({
      code: 'PROVIDER_TIMEOUT',
    });
    const limited = fixture({ VOCAB_DICTIONARY_RATE_LIMIT_PER_MIN: '1' });
    await limited.runner.run(limited.free, 'fixture');
    await expect(
      limited.runner.run(limited.free, 'fixture'),
    ).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    expect(limited.fetch.calls).toHaveLength(1);
  });
  it('does not create fake content when provider reports empty senses', async () => {
    const f = fixture();
    f.fetch.handler = () =>
      Promise.resolve(
        dictionaryJson([{ ...freeDictionaryFixture[0], meanings: [] }]),
      );
    expect(await f.runner.run(f.free, 'fixture')).toEqual([]);
  });
  it('markup output is inert, bounded, DTD-free and does not misattach POS/example across ambiguous groups', () => {
    expect(
      plainText(
        '&lt;img src=x onerror=alert(1)&gt; <script>execute()</script> harmless',
      ),
    ).not.toMatch(/[<>]|execute/);
    expect(() =>
      cambridgeSenses(
        '<!DOCTYPE x [<!ENTITY x SYSTEM "http://localhost/private">]>',
      ),
    ).toThrow();
    expect(
      cambridgeSenses(
        '<entry><pos>noun</pos><pos>verb</pos><def>First.</def><def>Second.</def><example>Ambiguous.</example><span class="cefr">C2</span></entry>',
      ),
    ).toEqual([{ definitionEn: 'First.' }, { definitionEn: 'Second.' }]);
    expect(cambridgeSenses('<unknown>Not a sense contract.</unknown>')).toEqual(
      [{}],
    );
  });
});

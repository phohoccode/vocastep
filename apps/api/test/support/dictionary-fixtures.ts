import { DictionaryFetch } from '../../src/enrichment/dictionary-http';

/** Test approval declarations are fictional fixtures, never operator/live approval. */
export function dictionaryTestConfig(persist = false): Record<string, unknown> {
  const flags: Record<string, unknown> = {
    NODE_ENV: 'test',
    DATABASE_URL:
      'mysql://127.0.0.1:3306/vocastep_learning_engine_test_aabbcc112233',
    ENRICHMENT_ENABLED: 'true',
    VOCAB_DICTIONARY_LIVE_ENABLED: 'true',
    VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS: '100',
    VOCAB_OXFORD_APP_ID: 'test-only-id',
    VOCAB_OXFORD_APP_KEY: 'test-only-secret-not-real',
    VOCAB_CAMBRIDGE_ACCESS_KEY: 'test-only-access-not-real',
    VOCAB_CAMBRIDGE_DICTIONARY_CODE: 'fixture-dataset',
  };
  for (const provider of ['FREE_DICTIONARY', 'OXFORD', 'CAMBRIDGE'])
    Object.assign(flags, {
      [`VOCAB_${provider}_LOOKUP_APPROVED`]: 'true',
      [`VOCAB_${provider}_PERSISTENCE_APPROVED`]: String(persist),
      [`VOCAB_${provider}_REDISTRIBUTION_APPROVED`]: String(persist),
      [`VOCAB_${provider}_COMMERCIAL_APPROVED`]: String(persist),
      [`VOCAB_${provider}_LICENSE_REFERENCE`]:
        'https://license.example.test/synthetic-approval-fixture',
      [`VOCAB_${provider}_LICENSE_REVIEWED_BY`]: 'SYNTHETIC_TEST_REVIEWER',
      [`VOCAB_${provider}_LICENSE_REVIEWED_AT`]: '2026-10-21T00:00:00.000Z',
    });
  return flags;
}
export const dictionaryJson = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
export const freeDictionaryFixture = [
  {
    word: 'fixtureword',
    phonetics: [
      {
        text: '/test/',
        audio: 'https://never-download.example.test/audio.mp3',
      },
    ],
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          {
            definition: 'A self-authored first fixture sense.',
            example: 'This is a fixture example.',
          },
          { definition: 'A self-authored second fixture sense.' },
        ],
      },
      {
        partOfSpeech: 'verb',
        definitions: [{ definition: 'A self-authored verb fixture sense.' }],
      },
    ],
  },
];
export class ScriptedDictionaryFetch extends DictionaryFetch {
  readonly calls: { url: URL; options: RequestInit }[] = [];
  handler: (url: URL, options: RequestInit) => Promise<Response> = () =>
    Promise.resolve(dictionaryJson(freeDictionaryFixture));
  override request(url: URL, options: RequestInit): Promise<Response> {
    this.calls.push({ url, options });
    return this.handler(url, options);
  }
}

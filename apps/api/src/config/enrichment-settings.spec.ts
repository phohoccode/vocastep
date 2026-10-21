import { enrichmentEnvironment } from './enrichment-settings';
import { validateEnvironment } from './environment';
import { dictionaryTestConfig } from '../../test/support/dictionary-fixtures';
describe('validated enrichment environment', () => {
  it('defaults flags OFF, no fake keys and fixed official API bases', () => {
    const c = enrichmentEnvironment({});
    expect(c.enabled).toBe(false);
    expect(c.liveEnabled).toBe(false);
    expect(c.oxford.appKey).toBe('');
    expect(c.cambridge.dictionaryCode).toBe('');
    expect(c.timeoutMs).toBe(8000);
    expect(c.defaultProvider).toBe('FREE_DICTIONARY');
    expect(
      validateEnvironment({ ENRICHMENT_ENABLED: 'false' }).ENRICHMENT?.enabled,
    ).toBe(false);
  });
  it.each([
    { ENRICHMENT_ENABLED: 'yes' },
    { VOCAB_DICTIONARY_LIVE_ENABLED: true },
    { VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS: '0' },
    { VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS: '15001' },
    { VOCAB_DICTIONARY_MAX_CONCURRENCY: '6' },
    { VOCAB_DICTIONARY_RATE_LIMIT_PER_MIN: '1.5' },
    { VOCAB_DICTIONARY_DAILY_REQUEST_BUDGET: '-1' },
    { VOCAB_OXFORD_APP_KEY: 'only-one-key' },
    { VOCAB_OXFORD_LANGUAGE: 'any-language' },
    { VOCAB_CAMBRIDGE_DICTIONARY_CODE: '../private' },
    { VOCAB_DICTIONARY_DEFAULT_PROVIDER: 'unknown' },
  ])('rejects invalid typed configuration %p', (input) =>
    expect(() => enrichmentEnvironment(input)).toThrow(),
  );
  it.each([
    'http://api.dictionaryapi.dev/api/v2',
    'https://evil.example.test/api/v2',
    'https://api.dictionaryapi.dev.evil.test/api/v2',
    'https://key:secret@api.dictionaryapi.dev/api/v2',
    'https://api.dictionaryapi.dev:444/api/v2',
    'https://api.dictionaryapi.dev/api/v2?endpoint=private',
  ])('rejects SSRF base %s', (value) =>
    expect(() =>
      enrichmentEnvironment({ VOCAB_FREE_DICTIONARY_BASE_URL: value }),
    ).toThrow('approved HTTPS'),
  );
  it('requires documented operator review separately for lookup and persistence', () => {
    expect(() =>
      enrichmentEnvironment({ VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'true' }),
    ).toThrow('LICENSE_REFERENCE');
    expect(() =>
      enrichmentEnvironment({
        ...dictionaryTestConfig(),
        VOCAB_FREE_DICTIONARY_LICENSE_REVIEWED_BY: '',
      }),
    ).toThrow('reviewer');
    const config = enrichmentEnvironment(dictionaryTestConfig());
    expect(config.licenses.FREE_DICTIONARY.lookupApproved).toBe(true);
    expect(config.licenses.FREE_DICTIONARY.persistenceApproved).toBe(false);
  });
  it('does not echo key values in configuration errors', () => {
    expect(() =>
      enrichmentEnvironment({ VOCAB_OXFORD_APP_KEY: 'private-token-test' }),
    ).toThrow('supplied together');
    try {
      enrichmentEnvironment({ VOCAB_OXFORD_APP_KEY: 'private-token-test' });
    } catch (error) {
      expect(String(error)).not.toContain('private-token-test');
    }
  });
  it('requires a timezone in the recorded license review timestamp', () => {
    expect(() =>
      enrichmentEnvironment({
        ...dictionaryTestConfig(),
        VOCAB_FREE_DICTIONARY_LICENSE_REVIEWED_AT: '2026-10-21T12:00:00',
      }),
    ).toThrow('ISO timestamp');
  });
});

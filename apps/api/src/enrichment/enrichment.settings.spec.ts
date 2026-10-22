import { ConfigService } from '@nestjs/config';
import { EnrichmentSettings } from './enrichment.settings';
import { dictionaryTestConfig } from '../../test/support/dictionary-fixtures';
import { SyntheticProvider } from '../../test/support/synthetic.provider';
const enabled = {
  NODE_ENV: 'test',
  ENRICHMENT_ENABLED: 'true',
  ENRICHMENT_SYNTHETIC_ENABLED: 'true',
  DATABASE_URL:
    'mysql://127.0.0.1:3306/vocastep_learning_engine_test_aabbcc112233',
};
describe('enrichment local-only gate', () => {
  it('cannot enable a runtime fixture with flags or a test-looking database', () => {
    for (const NODE_ENV of ['development', 'test', 'production']) {
      const settings = new EnrichmentSettings(
        new ConfigService({ ...enabled, NODE_ENV }),
      );
      expect(settings.syntheticEnabled).toBe(false);
      expect(settings.status('synthetic').lookupAllowed).toBe(false);
    }
  });
  it('requires an explicitly injected test provider and rejects development even with injection', () => {
    expect(
      new EnrichmentSettings(
        new ConfigService(enabled),
        new SyntheticProvider(),
      ).syntheticEnabled,
    ).toBe(true);
    expect(
      new EnrichmentSettings(
        new ConfigService({ ...enabled, NODE_ENV: 'development' }),
        new SyntheticProvider(),
      ).syntheticEnabled,
    ).toBe(false);
  });
  it('defaults OFF', () =>
    expect(new EnrichmentSettings(new ConfigService({})).enabled).toBe(false));
  it('requires both exact flags and isolated loopback target', () => {
    expect(new EnrichmentSettings(new ConfigService(enabled)).enabled).toBe(
      true,
    );
    for (const override of [
      { NODE_ENV: 'production' },
      { ENRICHMENT_ENABLED: 'false' },
      { ENRICHMENT_SYNTHETIC_ENABLED: 'false' },
      {
        DATABASE_URL:
          'mysql://db.example.test:3306/vocastep_learning_engine_test_aabbcc112233',
      },
      { DATABASE_URL: 'mysql://localhost:3306/vocastep_dev' },
      { DATABASE_URL: 'malformed' },
    ])
      expect(
        new EnrichmentSettings(new ConfigService({ ...enabled, ...override }))
          .syntheticEnabled,
      ).toBe(false);
  });
  it.each(['MERRIAM_WEBSTER', 'EVP'])(
    'blocks live provider %s regardless of flags',
    (provider) => {
      expect(() =>
        new EnrichmentSettings(new ConfigService(enabled)).approve(provider),
      ).toThrow('Provider is not approved');
    },
  );
  it('keeps live disabled and distinguishes missing credentials from license denial', () => {
    const settings = new EnrichmentSettings(new ConfigService(enabled));
    expect(settings.status('free_dictionary')).toMatchObject({
      configured: true,
      lookupAllowed: false,
      applyAllowed: false,
      reasonCode: 'LIVE_LOOKUP_DISABLED',
    });
    expect(settings.status('oxford').reasonCode).toBe('MISSING_CREDENTIALS');
    expect(settings.status('cambridge').reasonCode).toBe('MISSING_CREDENTIALS');
  });
  it('separates lookup-only scopes and retained licensed apply from new outbound enable', () => {
    const lookupOnly = new EnrichmentSettings(
      new ConfigService(dictionaryTestConfig()),
    );
    expect(lookupOnly.status('free_dictionary')).toMatchObject({
      lookupAllowed: true,
      applyAllowed: false,
    });
    const licensed = new EnrichmentSettings(
      new ConfigService({
        ...dictionaryTestConfig(true),
        VOCAB_DICTIONARY_LIVE_ENABLED: 'false',
      }),
    );
    expect(licensed.status('free_dictionary')).toMatchObject({
      lookupAllowed: false,
      applyAllowed: true,
      reasonCode: 'LIVE_LOOKUP_DISABLED',
    });
    expect(
      new EnrichmentSettings(
        new ConfigService({
          ...enabled,
          ENRICHMENT_SYNTHETIC_ENABLED: 'false',
        }),
      ).status('synthetic').applyAllowed,
    ).toBe(false);
  });
});

import { ConfigService } from '@nestjs/config';
import { EnrichmentSettings } from './enrichment.settings';
const enabled = {
  NODE_ENV: 'test',
  ENRICHMENT_ENABLED: 'true',
  ENRICHMENT_SYNTHETIC_ENABLED: 'true',
  DATABASE_URL:
    'mysql://127.0.0.1:3306/vocastep_learning_engine_test_aabbcc112233',
};
describe('enrichment local-only gate', () => {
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
          .enabled,
      ).toBe(false);
  });
  it.each(['FREE_DICTIONARY', 'OXFORD', 'MERRIAM_WEBSTER', 'CAMBRIDGE', 'EVP'])(
    'blocks live provider %s regardless of flags',
    (provider) => {
      expect(() =>
        new EnrichmentSettings(new ConfigService(enabled)).approve(provider),
      ).toThrow('Provider is not approved');
    },
  );
});

import { ConfigService } from '@nestjs/config';
import { writeFile } from 'node:fs/promises';
import { IntegrationsService } from './integrations.service';
import { EnrichmentSettings } from '../enrichment/enrichment.settings';
import { ProviderRegistry } from '../enrichment/provider.registry';
import { DictionaryHttp } from '../enrichment/dictionary-http';
import {
  FreeDictionaryProvider,
  OxfordProvider,
  CambridgeProvider,
} from '../enrichment/live-adapters';
import { GoogleTtsProvider } from '../media-enrichment/google-tts.provider';
import { MediaProviderTransport } from '../media-enrichment/provider-http';
import { validateEnvironment, type Environment } from '../config/environment';
import {
  dictionaryTestConfig,
  ScriptedDictionaryFetch,
} from '../../test/support/dictionary-fixtures';
import { fakeMediaConfiguration } from '../../test/support/fake-media-provider';

function fixture(overrides: Record<string, unknown> = {}) {
  const input = {
    ...dictionaryTestConfig(),
    MEDIA_STORAGE_PROVIDER: '',
    ...overrides,
  };
  const config = new ConfigService({ ...input, ...validateEnvironment(input) });
  const settings = new EnrichmentSettings(config);
  const fetch = new ScriptedDictionaryFetch();
  const http = new DictionaryHttp(settings, fetch);
  const registry = new ProviderRegistry(
    new FreeDictionaryProvider(settings, http),
    new OxfordProvider(settings, http),
    new CambridgeProvider(settings, http),
  );
  const transport = new MediaProviderTransport();
  const send = jest.spyOn(transport, 'send');
  const google = new GoogleTtsProvider(
    new ConfigService<Environment, true>(validateEnvironment(input)),
    transport,
  );
  return {
    config,
    registry,
    fetch,
    send,
    service: new IntegrationsService(config, settings, registry, google),
  };
}
describe('Admin integration status: configuration is not remote health', () => {
  it('does not mark enabled/configured integrations READY without evidence or perform a network probe', async () => {
    const f = fixture({
      MEDIA_ENRICHMENT_ENABLED: 'true',
      MEDIA_ENRICHMENT_WIKIMEDIA_ENABLED: 'true',
    });
    const result = await f.service.status();
    for (const id of ['FREE_DICTIONARY', 'WIKIMEDIA'])
      expect(result.providers.find((p) => p.providerId === id)).toMatchObject({
        state: 'UNKNOWN',
        configured: true,
        usable: null,
      });
    expect(result.providers.find((p) => p.providerId === 'R2')).toMatchObject({
      state: 'NOT_CONFIGURED',
    });
    expect(
      result.providers.find((p) => p.providerId === 'GOOGLE_TTS'),
    ).toMatchObject({ state: 'DISABLED' });
    expect(f.fetch.calls).toHaveLength(0);
    expect(f.send).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toMatch(
      /VOCAB_|private_key|access_token|CredentialsFile|storageKey/,
    );
  });
  it.each([
    ['AVAILABLE', 'READY', true],
    ['NO_MATCH', 'EMPTY', true],
    ['PROVIDER_TIMEOUT', 'UNAVAILABLE', false],
    ['PROVIDER_UNAVAILABLE', 'UNAVAILABLE', false],
    ['PROVIDER_ACCESS_DENIED', 'NOT_AUTHORIZED', false],
    ['PROVIDER_PLAN_RESTRICTED', 'LICENSE_RESTRICTED', false],
  ])('maps a recent %s observation to %s', async (code, state, usable) => {
    const f = fixture();
    f.registry.observe('FREE_DICTIONARY', String(code));
    expect(
      (await f.service.status()).providers.find(
        (p) => p.providerId === 'FREE_DICTIONARY',
      ),
    ).toMatchObject({ state, usable, code });
  });
  it('expires observations and never lets prior success override revoked license/disabled flags', async () => {
    jest.useFakeTimers();
    try {
      const f = fixture();
      f.registry.observe('FREE_DICTIONARY', 'AVAILABLE');
      jest.advanceTimersByTime(60001);
      expect(
        (await f.service.status()).providers.find(
          (p) => p.providerId === 'FREE_DICTIONARY',
        )?.state,
      ).toBe('UNKNOWN');
      const denied = fixture({
        VOCAB_FREE_DICTIONARY_LOOKUP_APPROVED: 'false',
      });
      denied.registry.observe('FREE_DICTIONARY', 'AVAILABLE');
      expect(
        (await denied.service.status()).providers.find(
          (p) => p.providerId === 'FREE_DICTIONARY',
        )?.state,
      ).toBe('LICENSE_RESTRICTED');
      const disabled = fixture({ VOCAB_DICTIONARY_LIVE_ENABLED: 'false' });
      disabled.registry.observe('FREE_DICTIONARY', 'AVAILABLE');
      expect(
        (await disabled.service.status()).providers.find(
          (p) => p.providerId === 'FREE_DICTIONARY',
        )?.state,
      ).toBe('DISABLED');
    } finally {
      jest.useRealTimers();
    }
  });
  it('reports missing provider keys separately from denied rights', async () => {
    const f = fixture({
      VOCAB_DICTIONARY_LIVE_ENABLED: 'true',
      VOCAB_OXFORD_APP_ID: '',
      VOCAB_OXFORD_APP_KEY: '',
    });
    expect(
      (await f.service.status()).providers.find(
        (p) => p.providerId === 'OXFORD',
      ),
    ).toMatchObject({ state: 'NOT_CONFIGURED', code: 'MISSING_CREDENTIALS' });
  });
  it('checks only the local Google credential file, never OAuth or synthesis, and rejects malformed files', async () => {
    const fake = await fakeMediaConfiguration();
    const f = fixture({
      MEDIA_ENRICHMENT_ENABLED: 'true',
      MEDIA_ENRICHMENT_GOOGLE_ENABLED: 'true',
      MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE:
        fake.settings.googleCredentialsFile,
      MEDIA_ENRICHMENT_GOOGLE_PROJECT: fake.settings.googleProject,
      MEDIA_ENRICHMENT_GOOGLE_TERMS_REFERENCE: fake.settings.termsReference,
      MEDIA_ENRICHMENT_GOOGLE_TERMS_REVIEWED_AT: fake.settings.termsReviewedAt,
    });
    try {
      expect(
        (await f.service.status()).providers.find(
          (p) => p.providerId === 'GOOGLE_TTS',
        ),
      ).toMatchObject({ configured: true, state: 'UNKNOWN', usable: null });
      await writeFile(fake.settings.googleCredentialsFile, '{invalid');
      expect(
        (await f.service.status()).providers.find(
          (p) => p.providerId === 'GOOGLE_TTS',
        ),
      ).toMatchObject({
        configured: false,
        state: 'NOT_CONFIGURED',
        usable: false,
      });
      expect(f.send).not.toHaveBeenCalled();
    } finally {
      await fake.cleanup();
    }
  });
});

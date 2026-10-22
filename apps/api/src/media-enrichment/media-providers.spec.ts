import { ConfigService } from '@nestjs/config';
import { mapCommons, WikimediaProvider } from './wikimedia.provider';
import {
  GoogleTtsProvider,
  assertVoice,
  pronunciationText,
} from './google-tts.provider';
import {
  assertProviderAddress,
  publicIpv4,
  boundedRead,
  providerJson,
  MediaProviderTransport,
} from './provider-http';
import { MediaEnrichmentException } from './media-enrichment.error';
import {
  commonsPage,
  FakeMediaProvider,
  fakeMediaConfiguration,
  mp3Bytes,
} from '../../test/support/fake-media-provider';
import type { Environment } from '../config/environment';
import { mediaEnrichmentSettings } from '../config/media-enrichment-settings';

describe('media providers: real adapters, offline transport', () => {
  it('keeps license/source/creator metadata as unverified and requires review', () => {
    expect(mapCommons(commonsPage())).toMatchObject({
      id: '333',
      provider: 'WIKIMEDIA',
      rightsStatus: 'REVIEW_REQUIRED',
      licenseId: 'CC BY 4.0',
      creator: 'Synthetic fixture author',
      verificationStatus: 'PROVIDER_METADATA_UNVERIFIED',
    });
    expect(mapCommons(commonsPage())?.attributionText).toContain(
      'commons.wikimedia.org',
    );
  });
  it.each([
    ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/'],
    ['CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/'],
    ['All rights reserved', ''],
    ['CC BY 4.0', 'https://attacker.example/licenses/by/4.0/'],
    ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ])('blocks mismatched/restricted license %s', (license, url) =>
    expect(mapCommons(commonsPage(333, license, url))?.rightsStatus).toBe(
      'BLOCKED',
    ),
  );
  it('flags share-alike and personal/derivative review separately', () => {
    const candidate = mapCommons(
      commonsPage(
        333,
        'CC BY-SA 4.0',
        'https://creativecommons.org/licenses/by-sa/4.0/',
      ),
    );
    expect(candidate?.rightsStatus).toBe('REVIEW_REQUIRED');
    expect(candidate?.restrictions).toContain('SHARE_ALIKE');
    expect(candidate?.restrictions).toContain(
      'SOURCE_AND_PERSONAL_RIGHTS_REVIEW',
    );
  });
  it.each([
    'http://upload.wikimedia.org/x',
    'https://127.0.0.1/x',
    'https://upload.wikimedia.org.evil.example/x',
    'https://user@upload.wikimedia.org/x',
    'https://upload.wikimedia.org:8443/x',
  ])('blocks unsafe URL %s', (url) =>
    expect(() => assertProviderAddress(new URL(url))).toThrow(),
  );
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '224.0.0.1',
  ])('blocks nonpublic pinned IP %s', (ip) =>
    expect(publicIpv4(ip)).toBe(false),
  );
  it('supports only intended public IPv4 and real allowlisted hosts', () => {
    expect(publicIpv4('208.80.154.224')).toBe(true);
    expect(() =>
      assertProviderAddress(new URL('https://upload.wikimedia.org/x')),
    ).not.toThrow();
  });
  it('uses controlled headword normalization and refuses oversized/SSML text', () => {
    expect(pronunciationText('  river bank  ', 100)).toBe('river bank');
    for (const text of ['', '<speak>bank</speak>', 'x'.repeat(101), 'bank\n']) {
      if (text === 'bank\n') continue; // Trimming edge whitespace is intentional; internal controls are blocked.
      expect(() => pronunciationText(text, 100)).toThrow();
    }
    expect(() => pronunciationText('bank\nword', 100)).toThrow();
  });
  it('rejects unsupported locale and locale/voice mismatch', () => {
    expect(() =>
      assertVoice(
        {
          text: 'bank',
          locale: 'en-GB',
          voice: 'en-US-Standard-A',
          speakingRate: 1,
          format: 'MP3',
        },
        [{ name: 'en-US-Standard-A', locales: ['en-US'], gender: 'FEMALE' }],
      ),
    ).toThrow();
  });
  it('defaults OFF and rejects invalid credential/budget configuration', () => {
    expect(mediaEnrichmentSettings({}).enabled).toBe(false);
    expect(() =>
      mediaEnrichmentSettings({ MEDIA_ENRICHMENT_DAILY_CHARACTERS: '0' }),
    ).toThrow();
    expect(() =>
      mediaEnrichmentSettings({ MEDIA_ENRICHMENT_GOOGLE_ENABLED: 'true' }),
    ).toThrow();
  });
  it('re-resolves numeric candidate and validates binary MIME before ingest', async () => {
    const transport = new FakeMediaProvider(),
      provider = new WikimediaProvider(transport);
    const candidate = await provider.candidate('333', 1000);
    await expect(
      provider.download(candidate, 1024, 1000),
    ).resolves.toBeInstanceOf(Buffer);
    await expect(
      provider.download(
        { ...candidate, providerSha1: '0'.repeat(40) },
        1024,
        1000,
      ),
    ).rejects.toMatchObject({ code: 'SOURCE_VERSION_CHANGED' });
    transport.missing = true;
    await expect(provider.candidate('333', 1000)).rejects.toMatchObject({
      code: 'PROVIDER_NOT_FOUND',
    });
  });
  it('bounds safe-read retries and sanitizes rate-limit response', async () => {
    const run = jest.fn().mockResolvedValue({
      status: 429,
      headers: {},
      body: Buffer.from('secret-provider-message'),
    });
    const response = await boundedRead(run);
    expect(run).toHaveBeenCalledTimes(2);
    expect(() => providerJson(response)).toThrow(MediaEnrichmentException);
    try {
      providerJson(response);
    } catch (e) {
      expect((e as Error).message).not.toContain('secret-provider');
    }
  });
  it('blocks an unapproved host before any real network request', async () => {
    await expect(
      new MediaProviderTransport().send(new URL('https://127.0.0.1/x'), {
        maximum: 10,
        timeoutMs: 100,
      }),
    ).rejects.toMatchObject({ code: 'UNSAFE_PROVIDER_URL' });
  });
  it('authenticates, maps voice/text/MP3, retries explicit429 once and never repeats ambiguous5xx', async () => {
    const fixture = await fakeMediaConfiguration();
    try {
      const transport = new FakeMediaProvider();
      transport.synthesis429Once = true;
      const provider = new GoogleTtsProvider(
        new ConfigService<Environment, true>({
          MEDIA_ENRICHMENT: fixture.settings,
        }),
        transport,
      );
      const input = {
        text: 'river bank',
        locale: 'en-US',
        voice: 'en-US-Standard-A',
        speakingRate: 1,
        format: 'MP3' as const,
      };
      expect(await provider.synthesize(input, 1024)).toEqual(mp3Bytes);
      expect(transport.syntheses).toBe(2);
      const sent = transport.calls.find((c) =>
        c.path.endsWith('text:synthesize'),
      );
      expect(JSON.parse(sent!.body!)).toMatchObject({
        input: { text: 'river bank' },
        voice: { languageCode: 'en-US', name: 'en-US-Standard-A' },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 1 },
      });
      transport.synthesisStatus = 503;
      await expect(provider.synthesize(input, 1024)).rejects.toMatchObject({
        code: 'PROVIDER_UNAVAILABLE',
      });
      expect(transport.syntheses).toBe(3);
      expect(
        transport.calls.filter((c) => c.host === 'oauth2.googleapis.com'),
      ).toHaveLength(1);
    } finally {
      await fixture.cleanup();
    }
  });
  it('does not retry a synthesis timeout and opens a bounded circuit after repeated failures', async () => {
    const fixture = await fakeMediaConfiguration();
    try {
      const transport = new FakeMediaProvider(),
        send = transport.send.bind(transport);
      let calls = 0;
      transport.send = async (url, options) => {
        if (url.pathname.endsWith('text:synthesize')) {
          calls++;
          throw new MediaEnrichmentException('PROVIDER_TIMEOUT', 504);
        }
        return send(url, options);
      };
      const provider = new GoogleTtsProvider(
        new ConfigService<Environment, true>({
          MEDIA_ENRICHMENT: fixture.settings,
        }),
        transport,
      );
      const input = {
        text: 'river bank',
        locale: 'en-US',
        voice: 'en-US-Standard-A',
        speakingRate: 1,
        format: 'MP3' as const,
      };
      for (let i = 0; i < 3; i++)
        await expect(provider.synthesize(input, 1024)).rejects.toMatchObject({
          code: 'PROVIDER_TIMEOUT',
        });
      await expect(provider.synthesize(input, 1024)).rejects.toMatchObject({
        code: 'PROVIDER_CIRCUIT_OPEN',
      });
      expect(calls).toBe(3);
      expect(provider.circuitState()).toBe('OPEN');
    } finally {
      await fixture.cleanup();
    }
  });
});

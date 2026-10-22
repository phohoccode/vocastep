import { generateKeyPairSync, createHash } from 'node:crypto';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MediaProviderTransport,
  type ProviderRequest,
  type ProviderResponse,
} from '../../src/media-enrichment/provider-http';
import { mediaEnrichmentSettings } from '../../src/config/media-enrichment-settings';

export const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
export const mp3Bytes = Buffer.from('ID3offline-synthetic-fixture');
export function commonsPage(
  id = 333,
  license = 'CC BY 4.0',
  licenseUrl = 'https://creativecommons.org/licenses/by/4.0/',
) {
  return {
    pageid: id,
    title: 'File:Offline river bank.png',
    imageinfo: [
      {
        mime: 'image/png',
        sha1: createHash('sha1').update(pngBytes).digest('hex'),
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Offline.png',
        thumburl:
          'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Offline.png/320px-Offline.png',
        extmetadata: {
          Artist: { value: 'Synthetic fixture author' },
          LicenseShortName: { value: license },
          LicenseUrl: { value: licenseUrl },
        },
      },
    ],
  };
}
const json = (body: unknown, status = 200): ProviderResponse => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: Buffer.from(JSON.stringify(body)),
});
/** CI-only fake at the network boundary: actual adapters/mapping/finalization still run. */
export class FakeMediaProvider extends MediaProviderTransport {
  calls: { host: string; path: string; body?: string }[] = [];
  syntheses = 0;
  synthesisStatus = 200;
  synthesis429Once = false;
  missing = false;
  page = commonsPage();
  override send(url: URL, options: ProviderRequest): Promise<ProviderResponse> {
    this.calls.push({
      host: url.hostname,
      path: url.pathname,
      body: options.body,
    });
    if (url.hostname === 'oauth2.googleapis.com')
      return Promise.resolve(
        json({
          access_token: 'offline-test-token',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
      );
    if (url.pathname.endsWith('/voices'))
      return Promise.resolve(
        json({
          voices: [
            {
              name: 'en-US-Standard-A',
              languageCodes: ['en-US'],
              ssmlGender: 'FEMALE',
            },
            {
              name: 'en-GB-Standard-A',
              languageCodes: ['en-GB'],
              ssmlGender: 'FEMALE',
            },
          ],
        }),
      );
    if (url.pathname.endsWith('text:synthesize')) {
      this.syntheses++;
      if (this.synthesis429Once && this.syntheses === 1)
        return Promise.resolve(json({}, 429));
      return Promise.resolve(
        json(
          { audioContent: mp3Bytes.toString('base64') },
          this.synthesisStatus,
        ),
      );
    }
    if (url.hostname === 'commons.wikimedia.org')
      return Promise.resolve(
        json({ query: { pages: this.missing ? [] : [this.page] } }),
      );
    return Promise.resolve({
      status: 200,
      headers: {
        'content-type': 'image/png',
        'content-length': String(pngBytes.length),
      },
      body: pngBytes,
    });
  }
}
export async function fakeMediaConfiguration() {
  const dir = await mkdtemp(join(tmpdir(), 'vocastep-stage5-'));
  const path = join(dir, 'synthetic-service-account.json');
  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  await writeFile(
    path,
    JSON.stringify({
      type: 'service_account',
      client_email: 'offline@synthetic-test.iam.gserviceaccount.com',
      private_key: pair.privateKey,
    }),
    { mode: 0o600 },
  );
  const settings = mediaEnrichmentSettings({
    MEDIA_ENRICHMENT_ENABLED: 'true',
    MEDIA_ENRICHMENT_WIKIMEDIA_ENABLED: 'true',
    MEDIA_ENRICHMENT_GOOGLE_ENABLED: 'true',
    MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE: path,
    MEDIA_ENRICHMENT_GOOGLE_PROJECT: 'synthetic-test',
    MEDIA_ENRICHMENT_GOOGLE_TERMS_REFERENCE:
      'https://cloud.google.com/terms/service-terms',
    MEDIA_ENRICHMENT_GOOGLE_TERMS_REVIEWED_AT: '2026-10-01',
    MEDIA_ENRICHMENT_RATE_PER_MINUTE: '60',
  });
  return {
    settings,
    cleanup: async () => {
      await unlink(path);
      await rmdir(dir);
    },
  };
}

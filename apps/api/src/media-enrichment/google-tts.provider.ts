import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile, stat } from 'node:fs/promises';
import { createPrivateKey, sign } from 'node:crypto';
import type { Environment } from '../config/environment';
import {
  MediaProviderTransport,
  boundedRead,
  providerJson,
  record,
  hasControls,
} from './provider-http';
import {
  enrichmentError,
  MediaEnrichmentException,
} from './media-enrichment.error';

export interface TtsInput {
  text: string;
  locale: string;
  voice: string;
  speakingRate: number;
  format: 'MP3';
}
export interface TtsVoice {
  name: string;
  locales: string[];
  gender: string;
}
export function pronunciationText(headword: string, maximum: number) {
  const text = headword.normalize('NFC').trim();
  if (
    !text ||
    [...text].length > maximum ||
    Buffer.byteLength(text, 'utf8') > 5000 ||
    hasControls(text) ||
    /[<>]/.test(text)
  )
    enrichmentError('TTS_INVALID_HEADWORD');
  return text;
}
export function assertVoice(input: TtsInput, voices: TtsVoice[]) {
  if (
    !['en-US', 'en-GB'].includes(input.locale) ||
    !/^(?:en-US|en-GB)-Standard-[A-Z]$/.test(input.voice) ||
    !voices.some(
      (v) => v.name === input.voice && v.locales.includes(input.locale),
    )
  )
    enrichmentError('TTS_UNSUPPORTED_VOICE');
}
@Injectable()
export class GoogleTtsProvider {
  private failures = 0;
  private openUntil = 0;
  circuitState() {
    return this.openUntil > Date.now() ? 'OPEN' : 'CLOSED';
  }
  private cached?: { token: string; expiresAt: number };
  private pending?: Promise<string>;
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly http: MediaProviderTransport,
  ) {}
  private settings() {
    const s = this.config.get('MEDIA_ENRICHMENT', { infer: true });
    if (
      !s?.enabled ||
      !s.googleEnabled ||
      !s.termsReference ||
      !s.termsReviewedAt
    )
      enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
    return s;
  }
  private async signingIdentity() {
    const s = this.settings();
    if ((await stat(s.googleCredentialsFile)).size > 65536)
      enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
    const credentials = record(
      JSON.parse(await readFile(s.googleCredentialsFile, 'utf8')) as unknown,
    );
    if (
      credentials.type !== 'service_account' ||
      typeof credentials.client_email !== 'string' ||
      !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9-]+\.iam\.gserviceaccount\.com$/.test(
        credentials.client_email,
      ) ||
      typeof credentials.private_key !== 'string'
    )
      enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
    const key = createPrivateKey(credentials.private_key);
    if (
      key.asymmetricKeyType !== 'rsa' ||
      (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    )
      enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
    return { email: credentials.client_email, key };
  }
  /** Local validation only: never requests a token, lists voices or synthesizes. */
  async credentialsConfigured(): Promise<boolean> {
    try {
      await this.signingIdentity();
      return true;
    } catch {
      return false;
    }
  }
  private async issueToken(): Promise<string> {
    const s = this.settings();
    try {
      const { email, key } = await this.signingIdentity();
      const now = Math.floor(Date.now() / 1000);
      const header = Buffer.from(
        JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
      ).toString('base64url');
      const claims = Buffer.from(
        JSON.stringify({
          iss: email,
          scope: 'https://www.googleapis.com/auth/cloud-platform',
          aud: 'https://oauth2.googleapis.com/token',
          iat: now,
          exp: now + 3600,
        }),
      ).toString('base64url');
      const unsigned = header + '.' + claims;
      const assertion =
        unsigned +
        '.' +
        sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url');
      const body = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString();
      const token = record(
        providerJson(
          await boundedRead(() =>
            this.http.send(new URL('https://oauth2.googleapis.com/token'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body,
              maximum: 16384,
              timeoutMs: s.timeoutMs,
            }),
          ),
        ),
      );
      if (
        typeof token.access_token !== 'string' ||
        token.access_token.length > 8192 ||
        /[\r\n]/.test(token.access_token) ||
        token.token_type !== 'Bearer' ||
        typeof token.expires_in !== 'number' ||
        token.expires_in < 60
      )
        enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
      this.cached = {
        token: token.access_token,
        expiresAt: Date.now() + Math.min(token.expires_in, 3600) * 1000 - 30000,
      };
      return token.access_token;
    } catch (e) {
      if (e instanceof MediaEnrichmentException) throw e;
      enrichmentError('GOOGLE_TTS_NOT_CONFIGURED', 503);
    }
  }
  private async authorization() {
    this.settings();
    if (this.cached && this.cached.expiresAt > Date.now())
      return this.cached.token;
    if (!this.pending) this.pending = this.issueToken();
    try {
      return await this.pending;
    } finally {
      this.pending = undefined;
    }
  }
  private async headers() {
    return {
      Authorization: 'Bearer ' + (await this.authorization()),
      'x-goog-user-project': this.settings().googleProject,
      'Content-Type': 'application/json; charset=utf-8',
    };
  }
  async voices(): Promise<TtsVoice[]> {
    const headers = await this.headers(),
      s = this.settings();
    const data = record(
      providerJson(
        await boundedRead(() =>
          this.http.send(
            new URL('https://texttospeech.googleapis.com/v1/voices'),
            { headers, maximum: 262144, timeoutMs: s.timeoutMs },
          ),
        ),
      ),
    );
    if (!Array.isArray(data.voices)) enrichmentError('PROVIDER_MALFORMED', 502);
    return data.voices.flatMap((value) => {
      const v = record(value);
      if (
        typeof v.name !== 'string' ||
        !/^(?:en-US|en-GB)-Standard-[A-Z]$/.test(v.name) ||
        !Array.isArray(v.languageCodes)
      )
        return [];
      return [
        {
          name: v.name,
          locales: v.languageCodes.filter(
            (l): l is string => l === 'en-US' || l === 'en-GB',
          ),
          gender:
            typeof v.ssmlGender === 'string' ? v.ssmlGender : 'UNSPECIFIED',
        },
      ];
    });
  }
  async synthesize(input: TtsInput, maximum: number) {
    if (this.openUntil > Date.now())
      enrichmentError('PROVIDER_CIRCUIT_OPEN', 503);
    try {
      const result = await this.performSynthesis(input, maximum);
      this.failures = 0;
      return result;
    } catch (e) {
      if (
        e instanceof MediaEnrichmentException &&
        [
          'PROVIDER_UNAVAILABLE',
          'PROVIDER_TIMEOUT',
          'PROVIDER_RATE_LIMIT',
        ].includes(e.code) &&
        ++this.failures >= 3
      )
        this.openUntil = Date.now() + 30000;
      throw e;
    }
  }
  private async performSynthesis(input: TtsInput, maximum: number) {
    assertVoice(input, await this.voices());
    const headers = await this.headers(),
      s = this.settings();
    const body = JSON.stringify({
      input: { text: input.text },
      voice: { languageCode: input.locale, name: input.voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: input.speakingRate },
    });
    const run = () =>
      this.http.send(
        new URL('https://texttospeech.googleapis.com/v1/text:synthesize'),
        {
          method: 'POST',
          headers,
          body,
          maximum: Math.ceil((maximum * 4) / 3) + 1024,
          timeoutMs: s.timeoutMs,
        },
      );
    let response = await run();
    // A timeout/5xx can occur after synthesis and billing. Never automatically repeat it.
    // Only an explicit provider429 is retried once; reserve two attempts conservatively.
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      response = await run();
    }
    const data = record(providerJson(response));
    if (
      typeof data.audioContent !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        data.audioContent,
      )
    )
      enrichmentError('PROVIDER_MALFORMED', 502);
    const bytes = Buffer.from(data.audioContent, 'base64');
    if (!bytes.length || bytes.length > maximum)
      enrichmentError('PROVIDER_SIZE_EXCEEDED', 413);
    return bytes;
  }
}

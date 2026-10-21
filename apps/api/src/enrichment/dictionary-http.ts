import { Injectable } from '@nestjs/common';
import {
  assertProviderUrl,
  type LiveProviderId,
} from '../config/enrichment-settings';
import { EnrichmentSettings } from './enrichment.settings';
import { EnrichmentException } from './enrichment.error';

/** Injectable interception boundary; default is Node's real HTTPS fetch, never a fixture. */
@Injectable()
export class DictionaryFetch {
  request(url: URL, options: RequestInit): Promise<Response> {
    return fetch(url, options);
  }
}
@Injectable()
export class DictionaryHttp {
  private window = Date.now();
  private calls = 0;
  private day = new Date().toISOString().slice(0, 10);
  private daily = 0;
  constructor(
    private readonly settings: EnrichmentSettings,
    private readonly transport: DictionaryFetch,
  ) {}
  async get(
    id: LiveProviderId,
    base: string,
    path: string,
    signal: AbortSignal,
    headers: Record<string, string> = {},
    noMatchOn404 = true,
  ): Promise<unknown> {
    this.settings.approve(id); // Even direct adapter/transport invocation cannot bypass opt-in/license.
    const url = new URL(base + '/' + path);
    try {
      assertProviderUrl(id, url, base);
    } catch {
      throw new EnrichmentException('PROVIDER_NOT_APPROVED');
    }
    if (signal.aborted) throw new EnrichmentException('PROVIDER_TIMEOUT');
    if (Date.now() - this.window >= 60000) {
      this.window = Date.now();
      this.calls = 0;
    }
    const day = new Date().toISOString().slice(0, 10);
    if (this.day !== day) {
      this.day = day;
      this.daily = 0;
    }
    if (
      ++this.calls > this.settings.config.ratePerMinute ||
      ++this.daily > this.settings.config.dailyBudget
    )
      throw new EnrichmentException('QUOTA_EXCEEDED');
    try {
      const response = await this.transport.request(url, {
        method: 'GET',
        headers: { Accept: 'application/json', ...headers },
        signal,
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (response.status === 404 && noMatchOn404) {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new EnrichmentException(
          response.status === 429
            ? 'PROVIDER_RATE_LIMIT'
            : response.status === 401
              ? 'PROVIDER_ACCESS_DENIED'
              : response.status === 403
                ? id === 'OXFORD'
                  ? 'PROVIDER_PLAN_RESTRICTED'
                  : 'PROVIDER_ACCESS_DENIED'
                : response.status >= 500
                  ? 'PROVIDER_UNAVAILABLE'
                  : response.status === 404
                    ? 'PROVIDER_PLAN_RESTRICTED'
                    : 'PROVIDER_MALFORMED',
        );
      }
      if (
        !/\bapplication\/(?:[a-z0-9.-]+\+)?json\b/i.test(
          response.headers.get('content-type') ?? '',
        ) ||
        Number(response.headers.get('content-length') ?? '0') > 262144 ||
        !response.body
      ) {
        await response.body?.cancel();
        throw new EnrichmentException('PROVIDER_MALFORMED');
      }
      const reader = response.body.getReader(),
        chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > 262144 || signal.aborted) {
            await reader.cancel();
            throw new EnrichmentException(
              signal.aborted ? 'PROVIDER_TIMEOUT' : 'PROVIDER_MALFORMED',
            );
          }
          chunks.push(chunk.value);
        }
      } finally {
        reader.releaseLock();
      }
      try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      } catch {
        throw new EnrichmentException('PROVIDER_MALFORMED');
      }
    } catch (error) {
      if (error instanceof EnrichmentException) throw error;
      throw new EnrichmentException(
        signal.aborted ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      );
    }
  }
}

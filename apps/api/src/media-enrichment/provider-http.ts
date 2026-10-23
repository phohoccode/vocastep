import { Injectable } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import {
  enrichmentError,
  MediaEnrichmentException,
} from './media-enrichment.error';

export interface ProviderResponse {
  status: number;
  headers: Record<string, string | undefined>;
  body: Buffer;
}
export interface ProviderRequest {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  maximum: number;
  timeoutMs: number;
}
const hosts = new Set([
  'commons.wikimedia.org',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'texttospeech.googleapis.com',
  'oauth2.googleapis.com',
]);
export function assertProviderAddress(url: URL) {
  if (
    url.protocol !== 'https:' ||
    !hosts.has(url.hostname) ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  )
    enrichmentError('UNSAFE_PROVIDER_URL');
}
export function publicIpv4(address: string): boolean {
  const p = address.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return false;
  const [a, b, c] = p;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}
/** Real HTTPS boundary. Pinned public IPv4 + original TLS server name prevent DNS rebinding.
 * No redirects (maximum zero), cookies, arbitrary hosts or environment HTTP proxies. */
@Injectable()
export class MediaProviderTransport {
  async send(url: URL, options: ProviderRequest): Promise<ProviderResponse> {
    assertProviderAddress(url);
    const deadline = Date.now() + options.timeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const addresses = await Promise.race([
        lookup(url.hostname, { all: true, family: 4 }),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new MediaEnrichmentException('PROVIDER_TIMEOUT', 504)),
            options.timeoutMs,
          );
        }),
      ]);
      if (!addresses.length || addresses.some((a) => !publicIpv4(a.address)))
        enrichmentError('UNSAFE_PROVIDER_URL');
      if (timer) clearTimeout(timer);
      return await new Promise<ProviderResponse>((resolve, reject) => {
        const remaining = deadline - Date.now();
        if (remaining <= 0)
          return reject(new MediaEnrichmentException('PROVIDER_TIMEOUT', 504));
        const req = request(
          {
            hostname: addresses[0].address,
            servername: url.hostname,
            port: 443,
            path: url.pathname + url.search,
            method: options.method ?? 'GET',
            headers: {
              'User-Agent': 'VocaStep-MediaEnrichment/1.0',
              Accept: 'application/json',
              ...options.headers,
              Host: url.hostname,
            },
          },
          (res) => {
            const chunks: Buffer[] = [];
            let size = 0;
            if (Number(res.headers['content-length'] ?? 0) > options.maximum) {
              res.destroy();
              reject(
                new MediaEnrichmentException('PROVIDER_SIZE_EXCEEDED', 413),
              );
              return;
            }
            res.on('data', (chunk: Buffer) => {
              size += chunk.length;
              if (size > options.maximum) {
                res.destroy();
                reject(
                  new MediaEnrichmentException('PROVIDER_SIZE_EXCEEDED', 413),
                );
              } else chunks.push(chunk);
            });
            res.on('error', () =>
              reject(new MediaEnrichmentException('PROVIDER_UNAVAILABLE', 503)),
            );
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 502,
                headers: {
                  'content-type': res.headers['content-type'],
                  'content-length': res.headers['content-length'],
                },
                body: Buffer.concat(chunks),
              }),
            );
          },
        );
        const timeout = setTimeout(
          () =>
            req.destroy(new MediaEnrichmentException('PROVIDER_TIMEOUT', 504)),
          remaining,
        );
        req.on('close', () => clearTimeout(timeout));
        req.on('error', (e) =>
          reject(
            e instanceof MediaEnrichmentException
              ? e
              : new MediaEnrichmentException('PROVIDER_UNAVAILABLE', 503),
          ),
        );
        req.end(options.body);
      });
    } catch (e) {
      if (e instanceof MediaEnrichmentException) throw e;
      return enrichmentError('PROVIDER_UNAVAILABLE', 503);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
export function providerResult(response: ProviderResponse): void {
  if (response.status >= 200 && response.status < 300) return;
  enrichmentError(
    response.status === 404
      ? 'PROVIDER_NOT_FOUND'
      : response.status === 429
        ? 'PROVIDER_RATE_LIMIT'
        : response.status === 401 || response.status === 403
          ? 'PROVIDER_ACCESS_DENIED'
          : 'PROVIDER_UNAVAILABLE',
    response.status === 404 ? 404 : response.status === 429 ? 429 : 503,
  );
}
export function providerJson(response: ProviderResponse): unknown {
  providerResult(response);
  if (
    !/^application\/(?:[a-z0-9.+-]*\+)?json\b/i.test(
      response.headers['content-type'] ?? '',
    )
  )
    enrichmentError('PROVIDER_MALFORMED', 502);
  try {
    return JSON.parse(response.body.toString('utf8')) as unknown;
  } catch {
    enrichmentError('PROVIDER_MALFORMED', 502);
  }
}
export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export const hasControls = (value: string) =>
  [...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
export const plain = (value: unknown, max = 500): string =>
  typeof value === 'string'
    ? value
        .replace(/<[^>]*>/g, '')
        .replace(/&(?:amp|quot|lt|gt|#\d+);/g, ' ')
        .split('')
        .map((c) => (hasControls(c) ? ' ' : c))
        .join('')
        .trim()
        .slice(0, max)
    : '';

/** Retry safe reads/token exchanges on explicit429/5xx. Ambiguous synthesis is never replayed. */
export async function boundedRead(run: () => Promise<ProviderResponse>) {
  let response = await run();
  if (response.status === 429 || response.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    response = await run();
  }
  return response;
}

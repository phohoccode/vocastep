import { Injectable } from '@nestjs/common';
import { EnrichmentException } from './enrichment.error';
import {
  fields,
  levels,
  limits,
  hasControlCharacters,
  isUrlLike,
  type Candidate,
  type DictionaryProvider,
  type Provenance,
} from './enrichment.types';

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export function normalize(
  provider: DictionaryProvider,
  raw: unknown,
  now = new Date(),
): Candidate[] {
  const rights = provider.rights;
  // Policy belongs to the registered adapter, never to a client or response's `approved` property.
  if (
    rights.display !== true ||
    (provider.id === 'SYNTHETIC'
      ? rights.verification !== 'APPROVED' ||
        !rights.persist ||
        !rights.redistribute ||
        rights.attribution !== 'SYNTHETIC_TEST_ONLY' ||
        rights.commercial !== false
      : ![
          'APPROVED_FOR_LOOKUP',
          'APPROVED_FOR_PERSISTENCE',
          'APPROVED',
        ].includes(rights.verification))
  )
    throw new EnrichmentException('RIGHTS_UNVERIFIED');
  if (
    !Array.isArray(raw) ||
    raw.length > 8 ||
    Buffer.byteLength(JSON.stringify(raw)) > 65536
  )
    throw new EnrichmentException('PROVIDER_MALFORMED');
  const seen = new Set<string>();
  return raw.map((item: unknown) => {
    if (
      !record(item) ||
      typeof item.id !== 'string' ||
      !/^[A-Za-z0-9_-]{1,60}$/.test(item.id) ||
      seen.has(item.id) ||
      !record(item.values)
    )
      throw new EnrichmentException('PROVIDER_MALFORMED');
    seen.add(item.id);
    const values: Candidate['values'] = {},
      provenance: Candidate['provenance'] = {};
    for (const field of fields) {
      const value = item.values[field];
      if (value === undefined || value === null || value === '') continue;
      if (
        typeof value !== 'string' ||
        value.trim().length > limits[field] ||
        !value.trim() ||
        hasControlCharacters(value) ||
        (field === 'ipa' && isUrlLike(value.trim()))
      )
        throw new EnrichmentException('PROVIDER_MALFORMED');
      let kind: Provenance['kind'] = 'provider_evidence';
      if (field === 'cefrLevel') {
        if (!levels.some((level) => level === value))
          throw new EnrichmentException('PROVIDER_MALFORMED');
        const evidence = item.cefrEvidence;
        // A bare level or evidence belonging to a different sense is unknown.
        if (
          !record(evidence) ||
          evidence.senseId !== item.id ||
          evidence.level !== value
        )
          continue;
        if (
          evidence.kind !== 'provider_evidence' &&
          evidence.kind !== 'heuristic_unverified'
        )
          continue;
        kind = evidence.kind;
      }
      values[field] = value.trim().normalize('NFC');
      provenance[field] = {
        provider: provider.id,
        dataset:
          provider.dataset ??
          (provider.id === 'SYNTHETIC'
            ? 'vocastep-authored-fixtures-v1'
            : provider.id.toLowerCase()),
        mode:
          provider.id === 'SYNTHETIC'
            ? 'synthetic'
            : provider.id === 'MANUAL'
              ? 'manual'
              : 'live',
        sourceRef: `${provider.id === 'SYNTHETIC' ? 'fixture' : provider.id.toLowerCase()}:${typeof item.providerSenseId === 'string' ? item.providerSenseId.slice(0, 500) : item.id}:${field}`,
        fetchedAt: now.toISOString(),
        rights: { ...rights },
        kind,
        evidence:
          provider.id === 'SYNTHETIC'
            ? 'SYNTHETIC_TEST_ONLY: authored fixture; not real dictionary/CEFR evidence'
            : 'Provider field observed in API response; no inferred translation or CEFR',
      };
    }
    return {
      id: item.id,
      providerSenseId:
        typeof item.providerSenseId === 'string'
          ? item.providerSenseId.slice(0, 500)
          : item.id,
      values,
      provenance,
      unavailable: fields.filter((field) => values[field] === undefined),
      review: 'NEEDS_REVIEW',
    };
  });
}

/** Process-local limits are intentionally for the isolated offline test mode only. No queue. */
@Injectable()
export class ProviderRunner {
  private active = 0;
  private window = Date.now();
  private calls = 0;
  private day = new Date().toISOString().slice(0, 10);
  private attempts = 0;
  async run(
    provider: DictionaryProvider,
    headword: string,
    timeoutMs = 1000,
    signal?: AbortSignal,
    options = {
      maxConcurrency: 2,
      ratePerMinute: 20,
      dailyBudget: 100,
      maxTimeoutMs: 1000,
    },
  ): Promise<Candidate[]> {
    normalize(provider, []); // Reject unapproved adapter policy before invoking it.
    if (signal?.aborted) throw new EnrichmentException('PROVIDER_TIMEOUT');
    if (this.active >= options.maxConcurrency)
      throw new EnrichmentException('QUOTA_EXCEEDED');
    if (Date.now() - this.window >= 60000) {
      this.window = Date.now();
      this.calls = 0;
    }
    const day = new Date().toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.attempts = 0;
    }
    if (++this.calls > options.ratePerMinute)
      throw new EnrichmentException('QUOTA_EXCEEDED');
    this.active++;
    let release = true;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (signal?.aborted) throw new EnrichmentException('PROVIDER_TIMEOUT');
        if (++this.attempts > options.dailyBudget)
          throw new EnrichmentException('QUOTA_EXCEEDED');
        const controller = new AbortController();
        const abort = () => controller.abort();
        signal?.addEventListener('abort', abort, { once: true });
        let timer: ReturnType<typeof setTimeout> | undefined;
        let settled = false;
        const work = Promise.resolve()
          .then(() => provider.lookup(headword, controller.signal))
          .finally(() => {
            settled = true;
          });
        try {
          const raw = await Promise.race([
            work,
            new Promise<never>((_resolve, reject) => {
              controller.signal.addEventListener(
                'abort',
                () => reject(new EnrichmentException('PROVIDER_TIMEOUT')),
                { once: true },
              );
              timer = setTimeout(
                abort,
                Math.max(1, Math.min(timeoutMs, options.maxTimeoutMs)),
              );
            }),
          ]);
          return normalize(provider, raw);
        } catch (error) {
          const safe =
            error instanceof EnrichmentException
              ? error
              : new EnrichmentException('PROVIDER_UNAVAILABLE');
          // An adapter that ignores cancellation retains its slot until it really
          // settles. Never multiply abandoned calls by retrying them.
          if (!settled) {
            await Promise.resolve();
            await Promise.resolve();
          }
          if (!settled) {
            release = false;
            void work.then(
              () => {
                this.active--;
              },
              () => {
                this.active--;
              },
            );
            throw safe;
          }
          if (
            signal?.aborted ||
            attempt === 2 ||
            ![
              'PROVIDER_TIMEOUT',
              'PROVIDER_RATE_LIMIT',
              'PROVIDER_UNAVAILABLE',
            ].includes(safe.code)
          )
            throw safe;
          await new Promise((resolve) =>
            setTimeout(resolve, 25 * 2 ** attempt),
          );
        } finally {
          if (timer) clearTimeout(timer);
          signal?.removeEventListener('abort', abort);
        }
      }
      throw new EnrichmentException('PROVIDER_UNAVAILABLE');
    } finally {
      if (release) this.active--;
    }
  }
}

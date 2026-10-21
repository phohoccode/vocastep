export const liveProviderIds = [
  'FREE_DICTIONARY',
  'OXFORD',
  'CAMBRIDGE',
] as const;
export type LiveProviderId = (typeof liveProviderIds)[number];
export type ProviderId = LiveProviderId | 'SYNTHETIC' | 'MANUAL';
export interface ProviderLicense {
  lookupApproved: boolean;
  persistenceApproved: boolean;
  redistributionApproved: boolean;
  commercialApproved: boolean;
  reference: string;
  reviewedBy: string;
  reviewedAt: string;
}
export interface EnrichmentConfig {
  enabled: boolean;
  syntheticEnabled: boolean;
  liveEnabled: boolean;
  defaultProvider: LiveProviderId;
  timeoutMs: number;
  maxConcurrency: number;
  ratePerMinute: number;
  dailyBudget: number;
  freeBaseUrl: string;
  oxford: { appId: string; appKey: string; baseUrl: string; language: string };
  cambridge: { accessKey: string; baseUrl: string; dictionaryCode: string };
  licenses: Record<LiveProviderId, ProviderLicense>;
}
export const providerId = (value: string): string => value.toUpperCase();
export const enrichmentEnvNames = [
  'ENRICHMENT_ENABLED',
  'ENRICHMENT_SYNTHETIC_ENABLED',
  'VOCAB_DICTIONARY_LIVE_ENABLED',
  'VOCAB_DICTIONARY_DEFAULT_PROVIDER',
  'VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS',
  'VOCAB_DICTIONARY_MAX_CONCURRENCY',
  'VOCAB_DICTIONARY_RATE_LIMIT_PER_MIN',
  'VOCAB_DICTIONARY_DAILY_REQUEST_BUDGET',
  'VOCAB_FREE_DICTIONARY_BASE_URL',
  'VOCAB_OXFORD_APP_ID',
  'VOCAB_OXFORD_APP_KEY',
  'VOCAB_OXFORD_BASE_URL',
  'VOCAB_OXFORD_LANGUAGE',
  'VOCAB_CAMBRIDGE_ACCESS_KEY',
  'VOCAB_CAMBRIDGE_BASE_URL',
  'VOCAB_CAMBRIDGE_DICTIONARY_CODE',
  ...liveProviderIds.flatMap((id) =>
    [
      'LOOKUP_APPROVED',
      'PERSISTENCE_APPROVED',
      'REDISTRIBUTION_APPROVED',
      'COMMERCIAL_APPROVED',
      'LICENSE_REFERENCE',
      'LICENSE_REVIEWED_BY',
      'LICENSE_REVIEWED_AT',
    ].map((suffix) => `VOCAB_${id}_${suffix}`),
  ),
];
const own = (input: Record<string, unknown>, key: string) => input[key];
function text(
  input: Record<string, unknown>,
  key: string,
  fallback = '',
): string {
  const value = own(input, key) ?? fallback;
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    [...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw new Error(`${key} must be a bounded single-line string`);
  return value.trim();
}
function bool(input: Record<string, unknown>, key: string): boolean {
  const value = own(input, key) ?? 'false';
  if (value !== 'true' && value !== 'false')
    throw new Error(`${key} must be true or false`);
  return value === 'true';
}
function number(
  input: Record<string, unknown>,
  key: string,
  fallback: string,
  min: number,
  max: number,
): number {
  const value = text(input, key, fallback);
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    throw new Error(`${key} must be an integer from ${min} to ${max}`);
  return Number(value);
}
const approvedBases: Record<LiveProviderId, readonly string[]> = {
  FREE_DICTIONARY: ['https://api.dictionaryapi.dev/api/v2'],
  OXFORD: [
    'https://od-api.oxforddictionaries.com/api/v2',
    'https://od-api-sandbox.oxforddictionaries.com/api/v2',
  ],
  CAMBRIDGE: ['https://dictionary.cambridge.org/api/v1'],
};
export function assertProviderUrl(
  id: LiveProviderId,
  url: URL,
  base: string,
): void {
  const route = url.pathname.slice(new URL(base).pathname.length);
  const allowedRoute =
    id === 'FREE_DICTIONARY'
      ? /^\/entries\/en\/[^/]+$/.test(route)
      : id === 'OXFORD'
        ? /^\/entries\/en-(?:gb|us)\/[^/]+$/.test(route)
        : /^\/dictionaries(?:\/[A-Za-z0-9_-]{1,60}\/(?:search|entries\/[^/]+))?$/.test(
            route,
          );
  if (
    !allowedRoute ||
    !approvedBases[id].includes(base) ||
    url.origin !== new URL(base).origin ||
    !url.pathname.startsWith(new URL(base).pathname + '/') ||
    url.username ||
    url.password ||
    url.hash ||
    (url.port && url.port !== '443')
  )
    throw new Error('Dictionary endpoint is not allowlisted');
}
export function enrichmentEnvironment(
  input: Record<string, unknown>,
): EnrichmentConfig {
  const base = (id: LiveProviderId, key: string) => {
    const value = text(input, key, approvedBases[id][0]);
    if (!approvedBases[id].includes(value))
      throw new Error(`${key} must be an approved HTTPS API base URL`);
    return value;
  };
  const licenses = Object.fromEntries(
    liveProviderIds.map((id) => {
      const prefix = `VOCAB_${id}_`;
      const license: ProviderLicense = {
        lookupApproved: bool(input, prefix + 'LOOKUP_APPROVED'),
        persistenceApproved: bool(input, prefix + 'PERSISTENCE_APPROVED'),
        redistributionApproved: bool(input, prefix + 'REDISTRIBUTION_APPROVED'),
        commercialApproved: bool(input, prefix + 'COMMERCIAL_APPROVED'),
        reference: text(input, prefix + 'LICENSE_REFERENCE'),
        reviewedBy: text(input, prefix + 'LICENSE_REVIEWED_BY'),
        reviewedAt: text(input, prefix + 'LICENSE_REVIEWED_AT'),
      };
      if (
        license.lookupApproved ||
        license.persistenceApproved ||
        license.redistributionApproved ||
        license.commercialApproved
      ) {
        let evidence: URL;
        try {
          evidence = new URL(license.reference);
        } catch {
          throw new Error(
            `${prefix}LICENSE_REFERENCE must be an HTTPS evidence URL`,
          );
        }
        if (
          evidence.protocol !== 'https:' ||
          evidence.username ||
          evidence.password ||
          evidence.search ||
          evidence.hash ||
          !license.reviewedBy ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
            license.reviewedAt,
          ) ||
          !Number.isFinite(Date.parse(license.reviewedAt))
        )
          throw new Error(
            `${prefix}license approval requires a reviewer, ISO timestamp and safe HTTPS evidence URL`,
          );
        if (!license.lookupApproved)
          throw new Error(
            `${prefix}persistence and distribution require lookup approval`,
          );
      }
      return [id, license];
    }),
  ) as Record<LiveProviderId, ProviderLicense>;
  const appId = text(input, 'VOCAB_OXFORD_APP_ID'),
    appKey = text(input, 'VOCAB_OXFORD_APP_KEY');
  if (Boolean(appId) !== Boolean(appKey))
    throw new Error(
      'VOCAB_OXFORD_APP_ID and VOCAB_OXFORD_APP_KEY must be supplied together',
    );
  const language = text(input, 'VOCAB_OXFORD_LANGUAGE', 'en-gb');
  if (!['en-gb', 'en-us'].includes(language))
    throw new Error('VOCAB_OXFORD_LANGUAGE must be en-gb or en-us');
  const dictionaryCode = text(input, 'VOCAB_CAMBRIDGE_DICTIONARY_CODE');
  if (dictionaryCode && !/^[A-Za-z0-9_-]{1,60}$/.test(dictionaryCode))
    throw new Error('VOCAB_CAMBRIDGE_DICTIONARY_CODE is invalid');
  const selected = providerId(
    text(input, 'VOCAB_DICTIONARY_DEFAULT_PROVIDER', 'free_dictionary'),
  );
  if (!liveProviderIds.some((id) => id === selected))
    throw new Error(
      'VOCAB_DICTIONARY_DEFAULT_PROVIDER must select an integrated live provider',
    );
  return {
    enabled: bool(input, 'ENRICHMENT_ENABLED'),
    syntheticEnabled: bool(input, 'ENRICHMENT_SYNTHETIC_ENABLED'),
    liveEnabled: bool(input, 'VOCAB_DICTIONARY_LIVE_ENABLED'),
    defaultProvider: selected as LiveProviderId,
    timeoutMs: number(
      input,
      'VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS',
      '8000',
      100,
      15000,
    ),
    maxConcurrency: number(
      input,
      'VOCAB_DICTIONARY_MAX_CONCURRENCY',
      '3',
      1,
      5,
    ),
    ratePerMinute: number(
      input,
      'VOCAB_DICTIONARY_RATE_LIMIT_PER_MIN',
      '30',
      1,
      60,
    ),
    dailyBudget: number(
      input,
      'VOCAB_DICTIONARY_DAILY_REQUEST_BUDGET',
      '100',
      1,
      1000,
    ),
    freeBaseUrl: base('FREE_DICTIONARY', 'VOCAB_FREE_DICTIONARY_BASE_URL'),
    oxford: {
      appId,
      appKey,
      baseUrl: base('OXFORD', 'VOCAB_OXFORD_BASE_URL'),
      language,
    },
    cambridge: {
      accessKey: text(input, 'VOCAB_CAMBRIDGE_ACCESS_KEY'),
      baseUrl: base('CAMBRIDGE', 'VOCAB_CAMBRIDGE_BASE_URL'),
      dictionaryCode,
    },
    licenses,
  };
}

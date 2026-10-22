export interface MediaEnrichmentSettings {
  enabled: boolean;
  wikimediaEnabled: boolean;
  googleEnabled: boolean;
  googleCredentialsFile: string;
  googleProject: string;
  termsReference: string;
  termsReviewedAt: string;
  timeoutMs: number;
  dailyRequests: number;
  dailyCharacters: number;
  ratePerMinute: number;
  concurrency: number;
  maxTextCharacters: number;
}

export function mediaEnrichmentSettings(
  input: Record<string, unknown>,
): MediaEnrichmentSettings {
  const text = (key: string, fallback = '') => {
    const value = input[`MEDIA_ENRICHMENT_${key}`] ?? fallback;
    if (
      typeof value !== 'string' ||
      value.length > 2048 ||
      [...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    )
      throw new Error(
        `MEDIA_ENRICHMENT_${key} must be a bounded single-line string`,
      );
    return value.trim();
  };
  const flag = (key: string) => {
    const value = text(key, 'false');
    if (!['true', 'false'].includes(value))
      throw new Error(`MEDIA_ENRICHMENT_${key} must be true or false`);
    return value === 'true';
  };
  const number = (key: string, fallback: number, maximum: number) => {
    const value = text(key, String(fallback));
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > maximum)
      throw new Error(`MEDIA_ENRICHMENT_${key} is outside its supported range`);
    return Number(value);
  };
  const result = {
    enabled: flag('ENABLED'),
    wikimediaEnabled: flag('WIKIMEDIA_ENABLED'),
    googleEnabled: flag('GOOGLE_ENABLED'),
    googleCredentialsFile: text('GOOGLE_CREDENTIALS_FILE'),
    googleProject: text('GOOGLE_PROJECT'),
    termsReference: text('GOOGLE_TERMS_REFERENCE'),
    termsReviewedAt: text('GOOGLE_TERMS_REVIEWED_AT'),
    timeoutMs: number('TIMEOUT_MS', 10000, 20000),
    dailyRequests: number('DAILY_REQUESTS', 100, 10000),
    dailyCharacters: number('DAILY_CHARACTERS', 10000, 1000000),
    ratePerMinute: number('RATE_PER_MINUTE', 10, 60),
    concurrency: number('MAX_CONCURRENCY', 2, 10),
    maxTextCharacters: number('MAX_TEXT_CHARACTERS', 100, 255),
  };
  if (
    result.googleEnabled &&
    (!result.googleCredentialsFile ||
      !/^[a-z][a-z0-9-]{4,62}$/.test(result.googleProject) ||
      !/^https:\/\/(?:cloud|docs\.cloud)\.google\.com\//.test(
        result.termsReference,
      ) ||
      !/^\d{4}-\d\d-\d\d$/.test(result.termsReviewedAt) ||
      !Number.isFinite(Date.parse(result.termsReviewedAt)) ||
      Date.parse(result.termsReviewedAt) > Date.now())
  )
    throw new Error(
      'Google media enrichment requires a credential reference, project and dated terms review',
    );
  return result;
}

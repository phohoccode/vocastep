export const integrationStates = [
  'NOT_CONFIGURED',
  'DISABLED',
  'NOT_AUTHORIZED',
  'LICENSE_RESTRICTED',
  'UNAVAILABLE',
  'EMPTY',
  'READY',
  'UNKNOWN',
] as const;
export type IntegrationState = (typeof integrationStates)[number];

export function integrationStateForCode(code: string): IntegrationState {
  if (
    [
      'ENRICHMENT_DISABLED',
      'LIVE_LOOKUP_DISABLED',
      'MEDIA_ENRICHMENT_DISABLED',
    ].includes(code)
  )
    return 'DISABLED';
  if (
    [
      'NOT_CONFIGURED',
      'MISSING_CREDENTIALS',
      'GOOGLE_TTS_NOT_CONFIGURED',
      'PROVIDER_NOT_CONFIGURED',
      'STORAGE_NOT_CONFIGURED',
    ].includes(code)
  )
    return 'NOT_CONFIGURED';
  if (
    [
      'LICENSE_NOT_APPROVED',
      'APPLY_NOT_ALLOWED',
      'RIGHTS_UNVERIFIED',
      'IMAGE_RIGHTS_BLOCKED',
      'PROVIDER_PLAN_RESTRICTED',
    ].includes(code)
  )
    return 'LICENSE_RESTRICTED';
  if (['PROVIDER_ACCESS_DENIED', 'PROVIDER_NOT_APPROVED'].includes(code))
    return 'NOT_AUTHORIZED';
  if (code === 'AVAILABLE') return 'READY';
  if (code === 'NO_MATCH') return 'EMPTY';
  if (
    [
      'PROVIDER_TIMEOUT',
      'PROVIDER_UNAVAILABLE',
      'PROVIDER_RATE_LIMIT',
      'PROVIDER_MALFORMED',
      'PROVIDER_CIRCUIT_OPEN',
      'STORAGE_PROVIDER_FAILURE',
      'QUOTA_EXCEEDED',
    ].includes(code)
  )
    return 'UNAVAILABLE';
  return 'UNKNOWN';
}

const messages: Record<IntegrationState, string> = {
  NOT_CONFIGURED: 'Required server configuration is missing or unreadable.',
  DISABLED: 'This integration is disabled.',
  NOT_AUTHORIZED: 'This integration is not authorized for use.',
  LICENSE_RESTRICTED: 'The required usage rights have not been granted.',
  UNAVAILABLE: 'The last request could not reach a usable provider response.',
  EMPTY: 'The last valid lookup returned no entries.',
  READY:
    'A recent lookup completed successfully; this is not a general health guarantee.',
  UNKNOWN: 'Configuration is present; provider health has not been verified.',
};

export function integrationStatus(
  providerId: string,
  enabled: boolean,
  configured: boolean,
  state: IntegrationState,
  code: string,
) {
  return {
    providerId,
    enabled,
    configured,
    state,
    code,
    usable: state === 'UNKNOWN' ? null : ['READY', 'EMPTY'].includes(state),
    message: messages[state],
    action:
      state === 'NOT_CONFIGURED'
        ? 'CONFIGURE_SERVER'
        : state === 'LICENSE_RESTRICTED'
          ? 'REVIEW_USAGE_RIGHTS'
          : state === 'NOT_AUTHORIZED'
            ? 'CHECK_PROVIDER_ACCESS'
            : state === 'DISABLED'
              ? 'ENABLE_FEATURE'
              : state === 'UNAVAILABLE'
                ? 'RETRY_LATER'
                : 'NONE',
  };
}

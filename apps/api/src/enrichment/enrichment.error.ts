import { HttpException } from '@nestjs/common';

const errors = {
  LIVE_LOOKUP_DISABLED: [503, 'Live dictionary lookup is disabled'],
  MISSING_CREDENTIALS: [503, 'Provider credentials are not configured'],
  NOT_CONFIGURED: [503, 'Provider dataset is not configured'],
  LICENSE_NOT_APPROVED: [
    403,
    'Lookup license has not been approved by the operator',
  ],
  APPLY_NOT_ALLOWED: [
    403,
    'Provider content is not approved for persistence or application',
  ],
  PROVIDER_ACCESS_DENIED: [
    403,
    'Provider denied access; verify credentials and approval',
  ],
  PROVIDER_PLAN_RESTRICTED: [
    403,
    'Provider plan or dataset access is restricted',
  ],
  ENRICHMENT_DISABLED: [503, 'Enrichment is disabled'],
  PROVIDER_NOT_APPROVED: [403, 'Provider is not approved for this use'],
  RIGHTS_UNVERIFIED: [422, 'Provider content rights could not be verified'],
  PROVIDER_TIMEOUT: [503, 'Provider timed out'],
  PROVIDER_UNAVAILABLE: [503, 'Provider is unavailable'],
  PROVIDER_RATE_LIMIT: [429, 'Provider request limit reached'],
  PROVIDER_MALFORMED: [422, 'Provider returned an unsupported response'],
  QUOTA_EXCEEDED: [429, 'Local enrichment quota exceeded'],
  ACTION_RUNNING: [409, 'Lookup is in progress; reload this suggestion'],
  TARGET_CHANGED: [409, 'Target changed; perform a new lookup'],
  REVISION_CONFLICT: [409, 'Suggestion changed; reload before deciding'],
  IDEMPOTENCY_CONFLICT: [
    409,
    'Idempotency key was already used with another request',
  ],
  OVERWRITE_CONFIRMATION_REQUIRED: [
    409,
    'Explicit confirmation is required for existing fields',
  ],
  DRAFT_REQUIRED: [
    409,
    'Only draft content without published dependencies can be changed',
  ],
  SUGGESTION_EXPIRED: [409, 'Suggestion expired; perform a new lookup'],
  SUGGESTION_TERMINAL: [409, 'Suggestion is no longer available for review'],
} as const;
export type EnrichmentErrorCode = keyof typeof errors;
export class EnrichmentException extends HttpException {
  readonly code: EnrichmentErrorCode;
  constructor(code: EnrichmentErrorCode) {
    super(errors[code][1], errors[code][0]);
    this.code = code;
  }
}

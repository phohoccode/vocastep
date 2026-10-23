# Stage 5 media enrichment API contract

Implemented source: `apps/api/src/media-enrichment/`; verification and live-test
limits: [backend report](./STAGE5_CODEX_BACKEND_IMPLEMENTATION_REPORT.md).
Updated2026-10-22. Codex does not modify Gemini frontend files.

## Routes/auth/envelope

Single prefix **`/api/v1/admin/media-enrichment`** (singular). All routes use
AuthEnabledGuard, AccessTokenGuard, current ACTIVE database ADMIN and trusted
Origin on POST. Operations are owner-scoped; another ADMIN receives404.
Existing envelope `{success:true,message,data}` and request IDs apply.
No provider credential/file contents/Google token is returned. Configured/mode
describe validated configuration flags, not a successful provider health probe.

| Method + suffix | Input |200 response data |
| --- | --- | --- |
| GET `/capabilities` | None | `{enabled,storageConfigured,providers,limits}`; works while disabled |
| GET `/images/search` | `senseId`, optional `query`1..160, `page`1..20, `provider=WIKIMEDIA` | `{provider,mode,query,page,limit:5,candidates,senseContext,hasMoreUnknown:true}` |
| POST `/images/import` | Image body below + UUIDv4 Idempotency-Key | Operation with DRAFT media on success |
| GET `/tts/voices` | None | `{provider,mode,voices:[{name,locales,gender}],formats:["MP3"],speakingRate:{min:0.75,max:1.25}}` |
| POST `/tts/estimate` | Entry/voice body without confirmRights | Exact headword preview/characters; unknown monetary price |
| POST `/tts/generate` | Entry/voice body + confirmRights:true + UUIDv4 Idempotency-Key | Durable operation |
| GET `/operations/:id` | Server operation ID | Durable operation/current media review state |
| POST `/operations/:id/retry` | No provider input; `{}` permitted | Reconcile bytes; bounded retry of a confirmed failed image; never another synthesis |

IDs max30 ASCII letters/digits/underscore/hyphen. Unknown DTO properties are400.
Clients cannot supply download URL, headword/text/SSML, source/license/creator,
status, role or price in these provider write bodies.

## Images

```json
{
  "senseId":"server-sense-id",
  "candidateId":"333",
  "provider":"WIKIMEDIA",
  "confirmRights":true,
  "verificationEvidence":"Checked source page, author, license and additional rights for this intended use.",
  "altText":"A grassy river bank beside flowing water",
  "acceptShareAlike":true
}
```

Candidate ID is a Commons numeric page ID1..12 digits. Evidence10..1000 chars,
altText1..255 nonblank. Confirmations are actual boolean true, not string/number.
acceptShareAlike is optional unless BY-SA; false/null are not accepted when present.

Search combines current entry.headword with English definition, falling back to
Vietnamese meaning; admin can override query. Returns sense context; never writes
media/intents/operations/associations/domain audits. Five results/page, no invented
total or guaranteed next page. Candidate fields:
`id,provider,title,thumbnailUrl,sourcePageUrl,originalAssetUrl,creator,licenseId,
licenseUrl,attributionText,retrievedAt,rightsStatus,restrictions,
verificationStatus,mime,providerSha1`. Unsafe URLs can be null; text is not HTML.

### 07K additive discovery preview contract (2026-10-23)

Routes, query bounds, import body and authorization are unchanged. Candidate
`thumbnailUrl` now accepts HTTPS on **upload.wikimedia.org** or
**thumb.wikimedia.org**; originals remain upload.wikimedia.org only. No wildcard
subdomains, userinfo, nondefault ports, fragments, HTTP image URLs or redirects.
Provider query strings are retained; they are public image URLs, not signed R2 URLs.

Candidates additionally include these optional fields (mapper supplies them;
older persisted provenance may omit them):

| Field | Meaning |
| --- | --- |
| `previewUrl: string|null` | Safe provider raster thumbnail; else a safe PNG/JPEG/WebP original fallback; else null. Never a generated/guessed thumbnail or raw SVG fallback. |
| `previewMime: string|null` | Provider thumbmime, or a raster suffix for legacy thumbnail responses; original MIME for an original fallback. |
| `previewStatus` | `THUMBNAIL`, `ORIGINAL` or `UNAVAILABLE`. URL/type availability, **not** network health or rights clearance. |
| `previewReasons: string[]` | Empty for a usable thumbnail. Otherwise `THUMBNAIL_MISSING`, `UNSAFE_THUMBNAIL_URL`, `UNSUPPORTED_THUMBNAIL_TYPE`; unavailable originals additionally use `ORIGINAL_PREVIEW_UNSUPPORTED` or `ORIGINAL_URL_UNAVAILABLE`. |
| `providerRestrictions: string` | Bounded plain-text upstream Restrictions metadata (empty when absent), retained separately from normalized decision codes and persisted in provenance. Never render as HTML. |

Use previewUrl for preview and retain existing thumbnailUrl compatibility. Render
through an image element with an error state; do not inject SVG/HTML or treat
sourcePageUrl as image bytes. A safe thumbnail can be shown for a BLOCKED original,
including an SVG whose Commons-provided PNG thumbnail is available. Import still
downloads the original, never the thumbnail, so SVG import remains BLOCKED with
UNSUPPORTED_IMAGE. Browser CSP/Next remote-image host policy must allow the exact
thumbnail host if such controls are enabled; that frontend change is owned by07K-B.

sourcePageUrl uses safe imageinfo.descriptionurl; if missing/unsafe, it uses
MediaWiki's documented numeric page-ID permalink `/w/index.php?curid=<pageid>`.
It is never synthesized from a file title. No source page is fetched as an image.

License identity accepts the existing BY/BY-SA versions and CC0/PDM families only.
Their exact creativecommons.org HTTP/HTTPS metadata URLs, optional trailing slash
and deed/deed.language forms normalize to canonical HTTPS URLs ending `/`. This
does not grant new license families or clear legal rights. Label **family and
version** must match the canonical URL. NC/ND/unknown, missing creator, unsafe
originals and unsupported original MIME remain BLOCKED. Missing label/URL adds
LICENSE_METADATA_MISSING alongside existing LICENSE_BLOCKED; mismatches retain
LICENSE_METADATA_MISMATCH. SHARE_ALIKE, ADDITIONAL_RIGHTS_REVIEW and
SOURCE_AND_PERSONAL_RIGHTS_REVIEW remain independent obligations, not errors in
preview. Provider metadata remains PROVIDER_METADATA_UNVERIFIED; valid candidates
remain REVIEW_REQUIRED, not automatically ALLOWED. Empty creator stays empty;
any UI “anonymous” fallback is not authorship verification.

Retry source fingerprints now also bind MIME, title, creator, source page,
attribution, sorted restrictions, rightsStatus and verificationStatus. Changed
metadata rejects with409 SOURCE_VERSION_CHANGED before re-download. Preview URL
and retrievedAt changes alone do not invalidate the attested original. Older
failed operations with legacy fingerprints fail closed; explicit fresh review
and a new import request are needed. Completed operation replay is unchanged.

Search still uses headword + definition/meaning unless the admin overrides query.
Provider relevance is not a verified semantic match and no confidence is invented.
Return senseContext to the selector; users can refine the query after inspecting
the meaning. Search does not silently filter all ambiguous results to empty.

Usable candidates are REVIEW_REQUIRED, with PROVIDER_METADATA_UNVERIFIED;
none are legally cleared automatically. NC/ND/unknown or mismatched license,
unsafe host, unsupported MIME and missing creator are BLOCKED. Supported matching
license identifiers/URLs: CC BY/BY-SA2.0/2.5/3.0/4.0, CC0/public-domain mark1.0.
Public domain/jurisdiction, SA, personal/subject/trademark and derivative rights
require explicit admin review. Attribution over500 fails for manual handling.

Import re-resolves page ID and rights before reservation/download. Client URLs or
edited creator/license metadata cannot override it. Exact HTTPS hosts, DNS-pinned
public IPv4, normal TLS host verification, zero redirects, byte/MIME/time limits
and shared checksum/signature/finalize/seal verification bound outbound access.
Only PNG/JPEG/WebP supported. Context changed during download fails TARGET_STALE.

Immutable MediaAsset.enrichmentProvenance stores candidate fields, intended
sense/entry, operation/policy version, evidence/SA acceptance, actor/time and
rightsVerified as an **admin attestation**, alongside still-unverified provider
metadata. This is not a legal warranty. No auto-link, approval or publication.

## TTS

```json
{
  "entryId":"server-entry-id",
  "locale":"en-US",
  "voice":"en-US-Standard-A",
  "speakingRate":1,
  "format":"MP3",
  "confirmRights":true
}
```

Omit confirmRights for estimate. GOOGLE_TTS only; en-US/en-GB Standard voices
returned by the actual Google voices API, rate0.75..1.25, MP3. Fixture/Neural2/
cross-locale voice IDs are rejected. Backend reads current entry.headword,
NFC-normalizes and trims edge whitespace, preserving case/internal wording.
Default100 code points, configurable up to255, with provider byte limit and no
controls/SSML. Meaning/Vietnamese context is never substituted for headword.

Estimate returns text,normalizedText,characters,reservedCharacters (two attempts),
priceStatus:UNKNOWN,currency:null,amount:null, budgetBasis:CHARACTERS,
maximumSynthesisAttempts:2 and pricingReference. This is a character budget,
not a currency quote/invoice cap/free-tier promise. Configure provider-side
billing/quota controls for live use. No invented monetary price.

Generation stores provider/Standard model/voice/locale/rate/format/text/entry and
dated operator terms review plus actor/time provenance. Daily UTC request and
character reservations and operation concurrency are checked with serializable
DB transactions before synthesis. Two attempts worth of characters are reserved;
failed/unknown reservations are not refunded. Per-admin operation requests/minute
are DB-checked. Search/options/estimate rate counters and3-failure/30s TTS circuit
are process-local; existing trusted-proxy/edge limiting is needed across replicas.

Safe read/token calls retry explicit429/5xx once after200ms. Synthesis retries only
explicit429 once. Timeout/network loss/5xx may follow billable work, so synthesis
is not automatically repeated. Service-account OAuth uses a backend-mounted
credential file, fixed Google endpoints and short in-memory token caching.

## Operation/replay/recovery

Operation data: `{id,kind,status,errorCode,media,createdAt,updatedAt,
recovery,reservedCharacters}`. TTS recovery is FINALIZE_EXISTING_BYTES_ONLY;
image recovery is FINALIZE_OR_RETRY_SAME_SOURCE. media is null until
receipt completion; afterward it is the current MediaAsset including provenance.
No signed URL is persisted. Example success projection (other MediaAsset fields
omitted):

```json
{"success":true,"data":{"id":"server-operation-id","kind":"TTS","status":"SUCCEEDED","errorCode":null,"media":{"id":"server-media-id","type":"AUDIO","status":"DRAFT","publicUrl":null},"reservedCharacters":20,"recovery":"FINALIZE_EXISTING_BYTES_ONLY"}}
```

The shared interceptor also supplies message; timestamps are UTC. Execution is
inline with durable reservation, not a background queue. Statuses RUNNING,
STORING, SUCCEEDED, FAILED, UNKNOWN. RUNNING past five minutes is reported UNKNOWN.
Concurrent same-key callers may see RUNNING or409 busy, then settled replay.
Success replay returns current review state; never resets APPROVED to DRAFT.

Same owner/key/body replays without another provider call. Changed body/same key
is409 IDEMPOTENCY_CONFLICT. New key/same immutable input is409 DUPLICATE_INPUT.
TTS identity includes entry/current text/voice/locale/rate/format/provider version.
Image identity includes sense/context/candidate/source-version/license fingerprint;
changing alt text/evidence cannot duplicate a successful import.

Preserve original key/body after response loss; replay to learn operation ID,
then poll. Retry first reconciles the same intent/pending/verified asset, never calls TTS.
UNKNOWN with no recoverable bytes requires operator reconciliation; do not mint
new keys to bypass charge protection. A confirmed FAILED image can be retried
explicitly at most three times after rechecking identical context/source fingerprint
and rights. Any old failed intent is cancelled before reserving a new upload UUID,
preventing a late PUT/finalize from creating a second asset. The operation stays the
same; successful replay never downloads again. Source SHA-1 is checked against the
downloaded bytes in addition to managed-storage SHA-256. Changed source requires
fresh admin selection/review. Existing missing/expired intent errors remain
applicable to TTS recovery. No Stage6 batch dashboard is added.

## Existing media review/link flows

Reuse GET `/api/v1/admin/media-assets`; private GET
`/api/v1/admin/media-uploads/:mediaId/preview` (60s signed URL, no-store);
POST `/api/v1/admin/media-assets/:id/approve` or `/reject`;
PATCH `/api/v1/admin/vocabulary-senses/:id` `{imageMediaId:mediaId|null}`;
PATCH `/api/v1/admin/vocabulary-entries/:id` `{pronunciationAudioId:mediaId|null}`.

DRAFT can attach for editing but never passes publication/readiness. Provider
assets must retain provenance/source/license/attribution and match intended target
and type. TTS must match current headword; unlink outdated audio when renaming.
Approve rechecks bytes and rights/metadata; changing license/attribution cannot
preserve approval. No auto-association/APPROVED/PUBLISHED or learner-engine change.

## Errors and Gemini mapping

Existing `{success:false,message,error:{code,details},requestId}`. DTO errors use
VALIDATION_ERROR and bounded field/codes/messages. New provider errors use safe
static code, generic message and details:[]; no raw upstream text.

| Status | Codes |
| --- | --- |
|400 | VALIDATION_ERROR, INVALID_IDEMPOTENCY_KEY, TTS_INVALID_HEADWORD, TTS_UNSUPPORTED_VOICE, INVALID_SEARCH_QUERY |
|401/403 | Existing UNAUTHORIZED/FORBIDDEN, including Origin/current role |
|404 | TARGET_NOT_FOUND, PROVIDER_NOT_FOUND, OPERATION_NOT_FOUND |
|409 | IMAGE_RIGHTS_BLOCKED, SHARE_ALIKE_CONFIRMATION_REQUIRED, IMAGE_ATTRIBUTION_TOO_LONG, IMAGE_RETRY_LIMIT, SOURCE_VERSION_CHANGED, TARGET_STALE, IDEMPOTENCY_CONFLICT, DUPLICATE_INPUT, MEDIA_ENRICHMENT_BUSY/CONFLICT, OPERATION_RUNNING/OUTCOME_UNKNOWN |
|413/502 | PROVIDER_SIZE_EXCEEDED / PROVIDER_MALFORMED |
|429 | MEDIA_ENRICHMENT_BUDGET_EXCEEDED, MEDIA_ENRICHMENT_RATE_LIMIT, PROVIDER_RATE_LIMIT |
|503/504 | MEDIA_ENRICHMENT_DISABLED, PROVIDER_NOT_CONFIGURED, GOOGLE_TTS_NOT_CONFIGURED, PROVIDER_ACCESS_DENIED/UNAVAILABLE/CIRCUIT_OPEN, PROVIDER_TIMEOUT |

Existing UPLOAD_*/STORAGE_* and review/link VALIDATION_ERROR details also apply.
HTTP200 UNKNOWN/FAILED is not a completed generation: inspect data.status.

Gemini's current fixture client was inspected read-only. Its plural
`/admin/media-enrichments`, `/tts/options`, fixture providers/Neural2 voices and
result shapes differ. Map to the singular prefix, GET voices + POST estimate,
GOOGLE_TTS, Standard voice name, numeric candidate ID, senseId/evidence/altText/SA,
sourcePageUrl/originalAssetUrl/attributionText and operation.data.media.id.
OPENVERSE/UNSPLASH/OPENAI/SYNTHETIC fixture providers are not implemented backend
capabilities. Fixtures must remain visibly offline and cannot establish rights
or real integration. Gemini must perform browser/API smoke against this contract;
Codex does not claim UI integration from fake-provider backend tests. An opt-in
real Nest/Prisma/R2 smoke also passed under the existing authorized smoke namespace;
Google/Wikimedia remained fake in that smoke. Browser CORS/playback remain NOT RUN.

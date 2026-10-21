# Admin content management and publication (Prompt 07)

Topic Editor 04F adds `GET /api/v1/admin/topics/:topicId/sense-options` for
paginated eligible sense selection and optional `search` on the existing media
list. See [Topic Editor backend contract](./TOPIC_EDITOR_UX_BACKEND_CONTRACT.md)
for exact picker fields, CEFR/status rules and the reused cover-upload workflow.

Media Studio 04M extends that same `search` to ID prefix and metadata substrings
(`altText`, `locale`, `accent`, `source`, `license`, `attribution`), combined with
existing type/status filters. See [04M API contract](./MEDIA_STUDIO_04M_API_CONTRACT.md)
for dialog field limits, review gates and response mappings.

All paths below start with `/api/v1/admin`. Every operation requires enabled authentication, a valid bearer access JWT and a current ACTIVE user whose database role is ADMIN. JWT/body role claims do not grant access. Auth remains off by default; no real `.env` change, public promotion endpoint, bootstrap account, password or token is provided.

Every write also requires `Origin` equal to configured `WEB_ORIGIN`; `Sec-Fetch-Site: cross-site` is rejected. Cookies alone cannot authorize these operations. Existing refresh-cookie/CORS/Origin rules remain intact. Anonymous requests under enabled auth return 401, STUDENT/TEACHER return 403, and disabled auth returns 503. Local manual smoke requires the developer's private auth configuration and an independently provisioned legitimate administrator. Automated tests create ephemeral principals only and clean them up; no persistent administrator is seeded.

## S3-compatible media upload routes

These routes use the same server-side ADMIN/auth/origin guards. `GET /admin/media-uploads/limits` returns the configured type and byte limits. `POST /admin/media-uploads/intents` accepts `requestId`, `type`, filename, MIME, byte size, SHA-256 and source/attribution/license metadata, then returns an expiring signed PUT URL and exact headers. The browser uploads directly to the private bucket. `POST /admin/media-uploads/intents/:id/finalize` verifies the owned object and creates one `DRAFT` `MediaAsset`; repeated finalization is idempotent. `POST /admin/media-uploads/intents/:id/cancel` removes only the intent's generated keys. `GET /admin/media-uploads/:id/preview` returns a short-lived private signed GET for an administrator. Storage errors use stable codes such as `STORAGE_NOT_CONFIGURED`, `UPLOAD_UNSUPPORTED_TYPE`, `UPLOAD_METADATA_MISMATCH` and `STORAGE_PROVIDER_FAILURE`; provider details and signed URLs are never returned in errors or logs.

Paths in this section are under `/api/v1`. `POST /admin/media-uploads/intents` requires a UUIDv4 `requestId` (reuse only with identical metadata), `type` IMAGE/AUDIO, safe filename hint up to 120 characters, exact MIME, positive integer `byteSize`, lowercase 64-character `sha256`, and nonblank `source`, `attribution`, `license`. IMAGE requires `altText`; AUDIO requires `locale` and `accent`. Caller-supplied `storageKey`, URL, owner, status and review fields are forbidden. A 201 success returns standard-envelope `{id, expiresAt, url, headers}`; signed URL/headers are temporary credentials, no-store. Browser PUT uses only those headers and raw file bytes. Finalize and cancel take `{}` and return a standard-envelope MediaAsset (200) or empty 204 respectively. `GET /admin/media-uploads/intents` returns the current actor's latest 100 `{id, expiresAt, cancelled}` unfinalized intents for scoped cleanup. Preview returns `{url}` in the envelope; any authorized Admin can preview editorial assets. Only the creating Admin can finalize/cancel the intent.

Errors use the existing `success:false`, safe `message`, `error:{code,details:[]}`, and `requestId` envelope. Storage codes/statuses: `STORAGE_NOT_CONFIGURED`/503, `STORAGE_PROVIDER_FAILURE`/503, `UPLOAD_UNSUPPORTED_TYPE`/415, `UPLOAD_SIZE_EXCEEDED`/413, `UPLOAD_INVALID_INTENT`/404 (also covers ownership/cancelled state), `UPLOAD_EXPIRED`/410, `UPLOAD_MISSING_OBJECT`/409, `UPLOAD_METADATA_MISMATCH`/400, `UPLOAD_QUOTA_EXCEEDED`/429 and `UPLOAD_CONFLICT`/409. DTO and authorization failures retain the existing validation/401/403 codes. Retry create with the same UUID after a lost create response; retry finalize with the same intent after a lost finalize response. Cancel and reselect after expiry or a validation change. Cancel is idempotent for unfinalized intents and retries exact-key cleanup; it refuses finalized assets.

Managed `storageKey`, MIME and public URL are immutable through manual PATCH. Approval derives the gateway URL from API configuration; reject/re-edit clears it. Manual external HTTPS metadata remains supported outside the feature's reserved key namespace. Public `GET /api/v1/media-assets/:id` returns bytes only for APPROVED/reviewed managed assets, never a storage-origin redirect; missing/DRAFT/ARCHIVED assets return 404. Human review and topic publication remain separate. Configuration, R2 CORS, safety/retention limits and verification boundaries are in [MEDIA_STORAGE.md](./MEDIA_STORAGE.md).

## Routes

| Method and path (under `/api/v1/admin`) | Behavior / successful status |
| --- | --- |
| GET `/topics` | Editorial list, 200; filters status, level, search, page, limit; includes vocabularyCount |
| POST `/topics` | Create DRAFT topic, 201 |
| GET `/topics/:id` | Topic, cover, ordered exact-sense associations and nested entry/media metadata, 200 |
| PATCH `/topics/:id` | Edit draft topic fields or set/clear coverMediaId, 200 |
| POST `/topics/:id/publish` | Atomic quality gate, publication and audit, 200 |
| POST `/topics/:id/unpublish` | PUBLISHED to DRAFT, publishedAt cleared, 200 |
| POST `/topics/:id/archive` | DRAFT to ARCHIVED without deleting content, 200 |
| POST `/topics/:topicId/vocabulary` | Attach existing exact sense to draft topic, 201 |
| PATCH `/topics/:topicId/vocabulary/:associationId` | Change displayOrder/note on that topic's association, 200 |
| DELETE `/topics/:topicId/vocabulary/:associationId` | Remove association only, 204/no body |
| GET `/vocabulary-entries` | Paginated headword search/status filter, sense summaries, 200 |
| POST `/vocabulary-entries` | Create DRAFT entry with server-derived canonical lookup spelling, 201 |
| GET `/vocabulary-entries/:id` | Entry with senses/image/pronunciation metadata, 200 |
| PATCH `/vocabulary-entries/:id` | Edit headword/IPA or set/clear pronunciationAudioId after unpublishing dependencies, 200 |
| POST `/vocabulary-entries/:id/archive` | Archive entry without deleting senses, 200 |
| POST `/vocabulary-entries/:entryId/senses` | Create DRAFT Vietnamese meaning/level/examples, 201 |
| PATCH `/vocabulary-senses/:id` | Edit sense fields or set/clear imageMediaId, 200 |
| POST `/vocabulary-senses/:id/archive` | Archive safely, preserving associations/history, 200 |
| GET `/media-assets` | Paginated type/status filters, internal editorial metadata, 200 |
| POST `/media-assets` | Create unapproved metadata only (DRAFT), 201 |
| PATCH `/media-assets/:id` | Edit DRAFT/rejected metadata; reset to DRAFT and clear review fields, 200 |
| POST `/media-assets/:id/approve` | Explicit metadata/licensing review assertion, 200 |
| POST `/media-assets/:id/reject` | Revoke/reject with required bounded internal reason, 200 |

Association identity reuses the existing composite primary key: `associationId` is the vocabulary sense ID within `topicId`. No duplicate surrogate association ID was introduced. A sense associated with another topic does not authorize access through the route topic; missing membership returns 404. Display orders are distinct nonnegative integers, bounded at 100000. Order swaps can use a temporary unused order with separate draft edits; there is no bulk reorder/import workflow. A topic is bounded at 100 associations; editorial guidance is 8–15 senses, with a hard publication minimum of 5.

## Input and lifecycle

List pages are one-based (default 1, maximum 100000); limits default to 20, maximum 50. Search is trimmed, bounded to 100 characters and treats `%`, `_` and backslash literally with parameterized Prisma queries. Topic order is displayOrder/title/id, entries headword/id, media newest createdAt/id. All IDs are bounded opaque identifiers and existence/association ownership is checked server-side.

Topic creation requires slug, title, description, cefrLevel; displayOrder is optional. Slugs are trimmed/lowercased and must match lowercase letters/digits separated by single hyphens. Generic create/patch DTOs reject status, role, actorId, nested relation writes and unknown fields. Patch fields are optional, with null accepted only for the three media attachments to disconnect them. Other optional text values must be strings, not null. Lengths mirror the schema; all order fields are bounded integers.

Entry create accepts headword and optional IPA. Its canonical lookup is computed from trim + NFC + lowercase, preserving the displayed spelling (NFC). The existing utf8mb4_unicode_ci uniqueness remains case/accent-insensitive; homograph/variant policy or a binary collation needs a separate reviewed design change. Clients cannot supply normalizedHeadword. Sense create requires meaningVi and cefrLevel; optional definitionEn/partOfSpeech/exampleSentence/exampleTranslationVi are supported. Media is attached through the explicit nullable IDs on patch DTOs, with kind/existence validation.

Entries and senses use existing ContentStatus: initially DRAFT, promoted together when a topic publishes, ARCHIVED via explicit archive. Editing safely returns an entry/sense to DRAFT and can restore archived content for review. Public preview excludes archived entries and nonpublished/mismatched senses. Editing a sense's level or a topic's level must preserve equality for every retained association; detach incompatible links first.

Published topics must first be explicitly unpublished before any topic field, cover, membership/order or note changes. Entry/sense edits and archival, media edits and rejection/revocation are blocked while any PUBLISHED topic references them, including shared entry pronunciation and topic covers. A stable 409 includes bounded public topic IDs/slugs identifying dependencies. All affected topics must be unpublished first; publication then reruns the full gate. ARCHIVED topics are retained and cannot be edited/published through generic patch. No topic, entry, sense or media hard-delete endpoint exists.

Media uses the existing DRAFT/APPROVED/ARCHIVED enum: ARCHIVED plus rejectionReason represents rejected metadata. Approval accepts only DRAFT. An approved asset cannot be patched; first reject it with a reason (after unpublishing dependencies), edit it to DRAFT, then approve again. `reviewedById` is always derived from the authenticated admin, with UTC reviewedAt. Metadata edits clear the reviewer/time/rejection reason, and audit preserves the event. Storage keys are server-side editorial values, never sent by public catalogue queries.

## Publication and media gate

A publishable draft needs a valid title/slug/target level and nonblank learner description; at least five distinct exact-sense associations; valid deterministic unique order; nonarchived entries/senses at the topic level; and nonblank headword/Vietnamese meaning.

Every sense must have an IMAGE and its entry must have pronunciation AUDIO. Both must be APPROVED with reviewer/time, a public HTTPS URL without embedded credentials, query or fragment, a matching image/audio MIME type, and nonblank source/attribution/license. Images additionally need meaningful alt text; audio needs a valid locale such as en-GB and an accent description. Optional topic covers pass the same approved-image gate. A storage key alone cannot make an asset publishable. Approval is the editor's explicit assertion, not independent verification of URL availability or legal rights; the API never fetches supplied URLs. No binary upload/storage provider was added.

Topic final validation, entry/sense status promotion, topic status/publication timestamp and audit writes execute in one Serializable Prisma transaction. All admin writes use this isolation to serialize against publication dependency reads. Deadlock/write conflicts retry at most three times, then return a safe 409 asking the caller to reload. Unique violations return a safe field-level 409. Audit failure rolls back the mutation. The concurrent publish/revoke invariant was tested on MariaDB; Oracle MySQL 8.4 execution is still NOT RUN.

Audit records reuse AuditLog: authenticated actor, constant action/target type, target ID, UTC timestamp and small allowlisted metadata (senseId or senseCount where needed). No full body, review reason, media URL, credentials, cookie or token is copied into audit metadata. Actions cover topic create/update/publish/unpublish/archive; entry/sense create/update/archive; association add/update/remove; media create/update/approve/reject. Failed mutations create no success event.

## Envelopes and examples

Swagger documents all 23 operations, validated request DTOs, protected bearer access, success envelopes/pagination, request ID and 400/401/403/404/409/503 errors. Existing global safe 500 handling is unchanged. Publication quality failures use the existing 400 VALIDATION_ERROR with field/codes/messages; conflict details are exposed only through a trusted content exception, while arbitrary HTTP exception text remains redacted. Details are capped to 50 for quality validation and 20 affected-topic references for conflicts.

Example draft body:

```json
{"slug":"everyday-objects","title":"Everyday objects","description":"Learn five familiar objects.","cefrLevel":"A1"}
```

Publishing with an empty JSON body `{}` may return:

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [{"field":"vocabulary","codes":["minimumFiveSenses"],"messages":["Attach at least five distinct vocabulary senses before publishing."]}]
  },
  "requestId": "admin-request-id"
}
```

Public `/cefr-levels` remains static/database-independent. Public topic/list/preview stay published-only, return approved public media projection only, and never expose review notes, reviewer identity, storage keys or audit data. DRAFT illustrative seed stays private. `.test` media and licensing assertions exist only in isolated test fixtures and are cleaned up; no production asset or real licence is supplied by this task.

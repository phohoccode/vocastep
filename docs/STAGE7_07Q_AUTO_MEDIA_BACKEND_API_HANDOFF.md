# 07Q — Topic auto media backend handoff

Implementation contract, 2026-10-23. Backend-owned; do not change Stage6 contracts.
All paths below are under `/api/v1`, use existing envelopes/request IDs, current
ACTIVE ADMIN guards, trusted Origin for POST, and private/no-store responses.
Runs/items are owner-scoped (foreign IDs return 404). No frontend files changed.

## Execution model

No background worker exists. POST start persists a snapshot and pending items;
the client explicitly POSTs `process` repeatedly (maximum 5 items per call).
Polling GET never performs work. A database lease serializes process calls;
after a restart the same run can be processed after lease expiry. TTS uses each
item's immutable Stage5 UUID key; an ambiguous synthesis is never repeated.
Images are per Sense; pronunciation is deduplicated per Entry. No automatic
approval, attachment or publication. Existing Stage5 policy remains authoritative.

## Routes

| Method/path | Body/result |
| --- | --- |
| GET `/admin/topics/:topicId/media-auto/plan?page=1&limit=20` | Full-topic counts/revision; paginated items, limit <=50. DB-only, no network calls or writes. |
| POST `/admin/topics/:topicId/media-auto/runs` | UUIDv4 Idempotency-Key; `{revision,modes:["REUSE","IMAGE_SEARCH","TTS"],tts?:{locale,voice,speakingRate,format:"MP3",confirmRights:true},maxReservedCharacters?:number}`. TTS requires explicit character budget and Stage5 validates voice/estimate before generation, per item. |
| GET `/admin/media-auto/runs/:runId` | Durable summary, real counts, configuration, character reservation ceiling, UTC times. |
| GET `/admin/media-auto/runs/:runId/items?page=1&limit=20&status=PENDING` | Paginated durable items/candidates/errors. |
| POST `/admin/media-auto/runs/:runId/process` | `{}`; up to 5 pending items, synchronous persisted results. Repeated calls safely advance the run. |
| POST `/admin/media-auto/runs/:runId/items/:itemId/retry` | `{}`; capped explicit retry. Stage5 reconciliation for existing operations, never blind TTS regeneration. |
| POST `/admin/media-auto/runs/:runId/items/:itemId/attach` | UUIDv4 Idempotency-Key; `{mediaAssetId,expectedRevision,expectedExistingMediaId?:string}`. Rechecks approved managed media/rights/target/bytes and draft dependencies. Replacement requires exact existing ID. |

Plan counts: `linkedSenses,distinctEntries,alreadyPlayable,missingImage,
missingAudio,reusableImage,reusableAudio,needsReview,blocked,ineligible`.
`alreadyPlayable` counts distinct words after the existing learner gate and safe
media URL checks, across the full topic (independent of the 20-question session cap).
It is zero when publication/learning prerequisites fail. GET plan is strictly DB-only:
`storageEvidence:DB_REFERENCE_ONLY_UNVERIFIED`, `STORAGE_NOT_CHECKED` per linked asset
and candidate restrictions. This count is metadata eligibility, not proof of bytes.
`learningReady:false` remains conservative until storage is checked. Start performs
bounded storage HEAD checks; pending run items retain object-missing/mismatch/unavailable
reasons and only verified library candidates. HEAD is not a playback/byte checksum
guarantee. Final attach verifies complete bytes/checksum/signature independently.
Plan revision is stable across DB-only and HEAD checks and binds target context plus
asset metadata timestamps. Item revision binds current topic/link/target context.
Topic safety bound is 2000 senses: larger topics fail explicitly, never truncate.

Plan items additionally carry a deterministic display key `id:IMAGE-<senseId>` or
`AUDIO-<entryId>` and a preview `status:PENDING|SKIPPED`. These display keys are not
persisted run item IDs; never send them to an attach/retry route.

Items use `type:IMAGE|AUDIO`, `targetId`, `entryId`, optional `senseId`, `headword`,
`meaningVi`, `revision`, `reasons`, `eligible`, `missing`, `candidates`. Audio has
one item per Entry even if many senses reference it. Candidates carry
`type,mediaAssetId?,previewUrl?,provider,source,license,attribution,rightsStatus,
restrictions,suggestedTarget,reviewStatus,rank,reasons`. Managed previews use
existing authenticated `/admin/media-uploads/:mediaId/preview`; signed URLs and
storage keys are never persisted in runs.

Run states: `PENDING,SUCCEEDED,PARTIAL_FAILED,FAILED`; leased work is projected
`RUNNING`, expired work remains resumable. Item states:
`PENDING,SUCCEEDED,FAILED,UNKNOWN,SKIPPED,ATTACHED`.
Successful search means discovery completed, not media approval/readiness.

## Existing review/import contracts

Wikimedia discovery remains REVIEW_REQUIRED / PROVIDER_METADATA_UNVERIFIED.
BLOCKED candidates retain restrictions, cannot import. Inspect each original and
submit the existing Stage5 `POST /admin/media-enrichment/images/import` with
candidate ID, senseId, evidence, alt text, confirmRights and SA consent if needed.
There is no batch-wide legal attestation or automatic import of unverified images.
Imported/generated media remains DRAFT. Review via existing approve/reject APIs.
Attach accepts a stored library/generated candidate, or an owner-scoped successful
Stage5 operation asset for that exact target (supports separately reviewed imports).
No arbitrary Media Library ID or external URL can be supplied as a substitute.

Errors include existing DTO/auth/storage/provider errors, plus stable 409
`AUTO_MEDIA_STALE`, `AUTO_MEDIA_BUSY`, `AUTO_MEDIA_DUPLICATE_RUN`,
`AUTO_MEDIA_PUBLISHED_TARGET`, `AUTO_MEDIA_OVERWRITE_CONSENT_REQUIRED`,
`AUTO_MEDIA_CANDIDATE_INVALID`, `AUTO_MEDIA_RETRY_LIMIT`; 413
`AUTO_MEDIA_TOPIC_TOO_LARGE`; 404 `AUTO_MEDIA_RUN_NOT_FOUND`/`AUTO_MEDIA_ITEM_NOT_FOUND`;
400 `AUTO_MEDIA_TTS_CONSENT_REQUIRED`; 409 `AUTO_MEDIA_BUDGET_EXCEEDED`.
Provider-specific failures are persisted per item, allowing other modes to proceed.

Example start (revision is returned by plan):

```json
{"revision":"<64 hex>","modes":["REUSE","IMAGE_SEARCH"]}
```

Example attach (revision is the current item revision from plan):

```json
{"mediaAssetId":"<approved candidate id>","expectedRevision":"<64 hex>"}
```

New additive migration `20261023000000_topic_auto_media` creates run/item/attachment
receipts and is required before these routes can persist runs.
No migration is applied to a default/development/production database by this task.


## Exact response shapes / frontend mapping (source verified)

Ordinary success: `{success:true,message,data}`; paged items use top-level `meta`.
Plan alone has `data.meta` alongside `data.items` and counts.
Start, get, process and retry all return the **same summary directly in data**:

```ts
{
  id, topicId, status, revision,
  options: {revision,modes,tts?,maxReservedCharacters?},
  modes, ttsConfig: object | null, maxReservedCharacters: number | null,
  counts: {total,pending,processed,succeeded,failed,skipped,attached},
  cost: {budgetBasis:'CHARACTERS',reservedCharacters,priceStatus:'UNKNOWN',amount:null,currency:null},
  execution:'EXPLICIT_BOUNDED_PROCESS_CALLS',
  recovery:'PROCESS_PENDING_AFTER_LEASE_THEN_EXPLICIT_RETRY',
  leaseUntil: string | null, createdAt, updatedAt
}
```

`process` does **not** return `{processed,remainingPending,run}`; read `data.counts`.
Persist original start UUID/body and run ID in UI state for lost-response/reload
recovery; GET never schedules background work. Retry body is exactly `{}` and
returns summary. Filters are `status` only; an invented `type` query is 400.
Candidate `suggestedTarget` is **`{type:'SENSE'|'ENTRY',id:string}`**, not a string.
Image search candidates also have `candidateId` and full safe `upstream` metadata
for the existing import review form. `previewPath` on managed candidates calls the
existing private preview endpoint; previewUrl is null until requested, never a
persisted signed URL. Current review status/source/attribution are rehydrated on
run-item reads; stored discovery rank/errors are historical results.

Attach returns `{runId,itemId,mediaAssetId,targetId,type,attached:true}`. Exact
same-key/body replay returns the original receipt after content revisions change.
Use a fresh plan's matching target revision for a new attach. A stale meaning's
image cannot attach even after refreshing revision: its immutable Stage5 context
receipt must match current headword + meaning + definition. Explicit source review
and a new import are needed. TTS candidates must match current text/Entry; if a
voice filter is supplied they also match locale, exact voice and speaking rate.

Reuse is deliberately conservative: exact original target provenance or an
existing exact editorial relationship is required. Filename/headword similarity,
license text alone, another Sense, and raw external media URLs do not establish
compatibility. DB-only plan candidates are suggestions with storage unknown;
start and final attach enforce managed objects. No Openverse adapter exists in
this source; only WIKIMEDIA and GOOGLE_TTS are accepted.

GET `/admin/batches` remains the Stage6 IMPORT/ENRICHMENT/MEDIA projection; it is
not silently widened to topic runs. Generated/imported Stage5 operations continue
appearing there normally. Topic run discovery currently requires retaining its ID;
there is no background worker, scheduled resume, or new list-runs endpoint.

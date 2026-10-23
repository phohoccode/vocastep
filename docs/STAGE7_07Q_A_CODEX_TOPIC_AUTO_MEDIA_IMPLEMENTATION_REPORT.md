# 07Q-A — Topic Auto Media backend implementation

2026-10-23, Asia/Saigon. **READY_FOR_UI_INTEGRATION** for the bounded backend
workflow documented in [API handoff](./STAGE7_07Q_AUTO_MEDIA_BACKEND_API_HANDOFF.md).
Live provider/R2/browser acceptance is **BLOCKED / NOT RUN** in this task; local
fake upstream/storage tests are not evidence of real external service success.

## Source snapshot and ownership

Repository `E:\Project\VocaStep`, HEAD `8888f81`; initial `git status --short`
empty. Node22.13.1, pnpm10.34.5, Prisma7.10.1. No API-nested AGENTS.md exists.
Read root AGENTS/README/manifests, API README, UI design/resources, Stage3 import
acceptance, Stage4 source/license decisions, Stage5 media contract/implementation,
Stage6 batch contract/implementation and current Stage7 Wikimedia, vocabulary
dependency, learner playability, M4A and final backend reports. Inspected actual
controllers/DTOs/repositories/providers/schema/migrations/tests rather than
assuming historical reports described current behavior.

Gemini changes appeared under `apps/web/**` during execution. They were inspected
read-only for handoff mapping and preserved; Codex did not edit frontend files,
their tests or frontend reports. No commit/push/deploy or real environment edits.

## Audit inventory and design decision

| Existing capability | Reuse / missing |
| --- | --- |
| Topic → TopicVocabulary → Sense → Entry | Reuse editorial relation/include; image target Sense, audio target Entry. No topic list pagination dependency. |
| Admin identity / Origin | Reuse AuthEnabledGuard, AccessTokenGuard, current ACTIVE database role, AdminGuard, AuthOriginGuard. Runs/items owner-scoped; foreign IDs404. |
| Managed upload lifecycle | Reuse MediaService ingest/assertReviewable and StorageProvider inspect; original intent → signed PUT → finalize → seal/checksum/signature path unchanged. |
| Review / publication | Reuse explicit media approve/reject APIs and PublicationService. Reject currently stores ARCHIVED + rejectionReason, not a distinct REJECTED enum; expose MEDIA_REJECTED reason as well. |
| Wikimedia | Reuse Stage5 search/import, exact allowlist, bounded download/bytes/MIME, source re-resolution/fingerprint and rights/provenance. No Openverse implementation exists. |
| Google TTS | Reuse Stage5 estimate/voice validation/generate/reservation/operation/retry. No mock/synthetic provider in product runtime. |
| Stage6 dashboard | Existing projection only represents one import/suggestion/provider receipt. It cannot safely represent multi-item Topic orchestration or atomic attachment actions. Kept its contract unchanged. |
| Durable Topic workflow | Missing. Add three small orchestration tables, each TTS item references its existing Stage5 UUID receipt; no second synthesis/upload pipeline. |
| Worker infrastructure | Missing. Explicit synchronous process calls, <=5 items each; no detached promise, cron, queue or invented background progress. |
| Learner readiness | Reuse actual contentSnapshot gate and safeGameUrl checks. Distinct words/images/audio remain necessary; five senses of one Entry never count as five words. |

## Implemented behavior

DB-only GET plan examines the complete Topic (explicit2000-sense ceiling,413
above it), deduplicates Entry audio and returns counts plus paged targets <=50.
It performs no storage/provider calls, writes, paid estimate or generation.
Media metadata is distinguished from object evidence: STORAGE_NOT_CHECKED and
DB_REFERENCE_ONLY_UNVERIFIED are explicit. `alreadyPlayable` is metadata learner
eligibility across the complete topic; `learningReady` conservatively stays false
in a DB-only plan. Existing `/topics/:id/readiness` contract remains unchanged.

Explicit start performs storage HEAD with concurrency<=8, verifies managed scope,
MIME/size and reviewed metadata, and persists all targets/results. Plan revision
is independent of the HEAD observation and binds current target/asset metadata.
No silently truncated50/100-row batch. Library discovery is bounded/chunked by
target IDs, with explicit413 if20,000 library candidates are exceeded. Matching
requires exact original target provenance or an existing exact editorial link;
no filename/headword-only or cross-sense guesses. Provider images additionally
require their immutable Stage5 context fingerprint to match current meaning.

Reuse produces candidates only: no upload, second approval, attachment or content
publication. Explicit voice configuration filters TTS reuse by locale, exact voice
and rate. Search constructs a bounded query containing headword, Vietnamese
meaning, English definition, part of speech, CEFR and Topic context; ranks preserve
provider relevance with explicit reasons, not an invented semantic confidence.
BLOCKED/unknown metadata restrictions remain visible. No import is performed
automatically: Commons candidates are still PROVIDER_METADATA_UNVERIFIED and need
per-image source/subject/license/evidence review through the existing import API.
This is a deliberate legal gate, not a fallback to fabricated licensed images.

TTS requires explicit true rights consent and a run-wide maximum character
reservation. The server computes two-attempt reservations from exact Entry text;
Stage5 estimate verifies current provider voice immediately before generation,
and existing daily UTC caps/concurrency/rate/terms gates remain authoritative.
One audio item/key per Entry; no multiplication by Sense count. Monetary prices
remain UNKNOWN; character limits are not a currency invoice ceiling. Disabled or
unavailable providers produce item errors while other targets can proceed.

Runs persist snapshots, results/errors, immutable provider UUID keys, attempts,
leases and real counts. Start UUID/body replays; changed body conflicts; a fresh
key for identical run input conflicts. A10-minute database lease serializes
process/retry, and lease-token fencing prevents an expired writer from saving.
After restart, pending items can resume explicitly after lease expiry; any
existing Stage5 synthesis receipt is replayed/reconciled. Unknown TTS outcomes
never trigger another synthesis. Explicit failed-item retries are capped at
three execution attempts. Retry results and audit writes are atomic.

Attach is a separate explicit UUID action and atomic receipt. It rechecks current
APPROVED reviewer state, managed media, bytes/checksum/signature, immutable asset
fingerprint, exact type/target/text/context/rights, live target revision, membership
and published dependencies. It rejects arbitrary media IDs and external URLs.
Replacing an existing different asset requires its exact ID as additional consent.
Same-key/body attach replay returns its original receipt after revision changes.
Media approval remains separate; no auto-approve/attach/publish or learner bypass.

## Exact API and errors

All routes below are under `/api/v1`; standard success/error envelope and requestId.

| Method/path | Payload |
| --- | --- |
| GET `/admin/topics/:topicId/media-auto/plan` | page/limit<=50; data has counts/revision/items/meta/capabilities/storageEvidence |
| POST `/admin/topics/:topicId/media-auto/runs` | UUID key; revision, modes; optional tts + maxReservedCharacters required for TTS |
| GET `/admin/media-auto/runs/:runId` | Owner-scoped summary/current real counts and reserved characters |
| GET `/admin/media-auto/runs/:runId/items` | DB-paged page/limit/status; current review metadata hydrated for candidates |
| POST `/admin/media-auto/runs/:runId/process` | `{}`; <=5 pending items; data is the summary directly |
| POST `/admin/media-auto/runs/:runId/items/:itemId/retry` | `{}`; explicit capped reconciliation/retry; summary directly |
| POST `/admin/media-auto/runs/:runId/items/:itemId/attach` | UUID key; mediaAssetId, expectedRevision, optional exact expectedExistingMediaId |

Examples, all field limits, response mapping and codes are maintained in the
handoff. Notable400 AUTO_MEDIA_TTS_CONSENT_REQUIRED and existing VALIDATION_ERROR;
404 AUTO_MEDIA_RUN_NOT_FOUND/ITEM_NOT_FOUND;409 AUTO_MEDIA_STALE/BUSY/
DUPLICATE_RUN/PUBLISHED_TARGET/CANDIDATE_INVALID/OVERWRITE_CONSENT_REQUIRED/
BUDGET_EXCEEDED/NOT_RETRYABLE/RETRY_LIMIT;413 AUTO_MEDIA_TOPIC_TOO_LARGE/
LIBRARY_TOO_LARGE. Existing provider/storage/auth statuses are retained per item.
No raw provider failures, credential paths, storage keys or signed URLs in runs.

## Changed files and migration

- New `apps/api/src/media-auto/`: module, controller, DTOs, types, coverage,
  target revision policy, repository, service and policy/validation unit tests.
- `apps/api/src/app.module.ts`: register module. Existing media/enrichment modules
  export their existing services/storage provider for reuse; no behavior rewrite.
- Prisma schema and additive `20261023000000_topic_auto_media/migration.sql`:
  MediaAutoRun, MediaAutoItem and MediaAutoAttachment; two RESTRICT/CASCADE run FKs,
  owner/key and owner/input uniqueness, item identity/order/provider-key uniqueness.
  Snapshot owner/topic/target IDs intentionally remain scalar historic identities;
  current existence/membership/role is checked on writes. No old data update/seed.
- Offline migration checker, guarded schema allowlist, persistence schema assertions,
  exact fixture cleanup, DB suite registration and thirteen-migration status text.
- `test/media-auto.db-spec.ts`:8 new local DB/HTTP scenarios. Existing
  `test/admin.e2e-spec.ts` enumerates all7 new routes for auth/Swagger assertions.
- This report and backend API handoff. No new dependency, lockfile, configuration,
  production file, `.env` or `.env.example` change is needed.

Migration SQL was generated by offline schema diff, reviewed for MariaDB/MySQL
types/JSON/index/FK compatibility, and applied only to a newly owned isolated
`127.0.0.1:3306/vocastep_learning_engine_test_4c9b07a6d132` MariaDB10.4.32 schema.
No default/dev/prod database migration/reset/seed. Oracle MySQL8.4 remains NOT RUN.

## Fresh verification and evidence

Private local credentials were resolved in memory through the existing guarded
test runner, never displayed or copied. Preflight verified server VERSION(), port,
DATABASE(), initial emptiness, allowlisted tables and all13 migration checksums.
All DB writers ran sequentially on this unique schema. Fixture cleanup is by exact
owned IDs, including run/item/attachment receipts. Postflight requires every
application table empty and history/checksums unchanged; the empty test schema is
retained, never broadly dropped. No R2 object was written/deleted in this task.

| Command / evidence | Result |
| --- | --- |
| `pnpm --filter @vocastep/api prisma:validate` | PASS |
| `pnpm --filter @vocastep/api prisma:check-migration` | PASS,13 migrations match offline schema |
| `pnpm --filter @vocastep/api lint` | PASS |
| `pnpm --filter @vocastep/api typecheck` / `exec tsc --noEmit` | PASS |
| Scoped Prettier `--check` on changed backend sources/tests/checker | PASS |
| `pnpm --filter @vocastep/api test` | PASS,42 suites /596 tests;19 new validation/context cases; UNIT_MOCK |
| `pnpm --filter @vocastep/api test:e2e` | PASS,22 suites /897 tests; HTTP_INTEGRATION, offline persistence doubles |
| Guarded create/migrate/test with exact schema confirmation | PASS,133/133 DB tests; DB_REAL_LOCAL, fake HTTPS/storage boundary |
| Focused `ts-node --project tsconfig.db.json test/media-auto.db-spec.ts` | PASS,8/8; actual Nest/Prisma local DB with fake provider/storage |
| `pnpm --filter @vocastep/api build` | PASS |
| `git diff --check` | PASS |
| Root `pnpm format:check` | FAIL,58 files, all under concurrently owned `apps/web/**`; backend scoped formatting passes; frontend files preserved |
| R2_REAL_TEST / PROVIDER_REAL_AUTHORIZED / BROWSER_REAL | NOT RUN; no new isolated external opt-in/budget; browser belongs to Gemini |

Test processes explicitly set MEDIA_STORAGE_PROVIDER=disabled and
MEDIA_ENRICHMENT_ENABLED=false before importing AppModule; individual integration
fixtures inject their isolated test configuration. The first unisolated HTTP run
loaded the preserved local `.env` and failed HTTPS gateway validation; it made no
provider calls and was rerun with these process-only overrides. Early tests caught
the empty-action DTO schema, new Swagger route enumeration, additive FK count,
static NodeNext test import, and ARCHIVED/reject lifecycle differences; these were
fixed and checks rerun. Tests were not weakened or license gates loosened.
The last small retry-audit atomicity, query-context and UUIDv4 header refinements
were followed by a fresh focused8/8 DB run and guarded empty/checksum postflight,
plus lint/type-check/build and scoped formatting. The133-test full run preceded
those refinements; it is not mislabeled as a later full rerun. Root validate is
not green because of the separately owned formatting failures above.

New DB coverage proves0/1/5/51/101 Sense pagination, five senses/one Entry audio
deduplication, no provider/ledger write from GET plan, concurrent start receipts,
changed-body/duplicate-run conflicts, owner/role/Origin/DTO bounds, lease expiry,
blocked Commons/no import, explicit source review/import→DRAFT→approve→Sense attach,
TTS single generation→DRAFT→approve→Entry attach, exact reuse, wrong type rejection,
budget/provider failure, ambiguous TTS/no second synthesis, retry cap, stale
meaning/target, published target rejection, explicit replacement consent,
DRAFT/rejected/broken managed objects, and no content publication/readiness bypass.

## Remaining boundaries and handoff

READY_FOR_UI_INTEGRATION means these source/API contracts and isolated backend
checks are available. It is not a production/full-system acceptance claim.
The deployment database needs the reviewed migration through its normal authorized
rollout. Full Topic processing requires repeated explicit process calls; no worker
or auto-resume is promised. UI must retain original start key/body and run ID;
there is no list-runs endpoint or new Stage6 dashboard type. Voice/search failures
can require explicit retry after rate windows; no undocumented synthetic fallback.

Manual/legacy library assets without exact context metadata are intentionally not
discovered by filename or guessed semantic similarity. Image search covers one
five-result provider page per Sense; refine/search/import manually when none is
valid. GET metadata cannot prove object delivery; HEAD cannot prove browser
playback; attach does re-read bytes. There is no automatically cleared Commons
candidate and no batch-wide substitute for per-image rights review. Character
ceilings do not replace provider billing controls. Live R2/Google/Wikimedia,
browser preview/playback/CORS and production throughput remain unverified.

Frontend source observed during parallel work had assumptions about process
wrapper and candidate suggestedTarget; the handoff now gives exact implemented
shapes. Codex did not patch Gemini files or claim their browser acceptance.

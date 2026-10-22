# Bulk text import MVP (Prompt 03A)

This is the implemented contract. The Phase 2
`BULK_IMPORT_API_CONTRACT_PROPOSAL.md` remains a proposal, not an approved runtime
contract. Its source policy, ADMIN owner scope, REVIEW/no-overwrite policy,
one-topic target, limits, explicit decisions and per-row transactions are retained.

For bounded text-only MVP, processing is synchronous: create returns 201,
preview/commit/retry return 200. Durable batches, rows and action receipts replace
the proposed background worker/outbox. There are no queues, media jobs, patch,
cancel, provider, evidence registry or automatic scheduling endpoints. Edit source
by creating another batch. Only SELF_AUTHORED assertions are supported; LICENSED
and row provenance are rejected until server-side rights verification exists.
Assertions do not certify rights. No existing core model gains invented provenance
or CEFR evidence fields.

All routes are under `/api/v1/admin/content-imports`, use the existing envelope,
current ACTIVE ADMIN identity, trusted Origin on writes, and owner-only batch access
(foreign batches return 404). POST bodies are JSON, route-scoped maximum 4 MiB;
source maximum 2 MiB UTF-8, 1,000 data rows, nine allowlisted CSV columns. Other
routes retain their existing body limits. Source format is explicit, never inferred
from MIME or a file extension. No multipart/XLSX/binary uploads.

## Routes and errors

| Method / suffix    | Request                                            | Response                                       |
| ------------------ | -------------------------------------------------- | ---------------------------------------------- |
| POST `/preview`    | PreviewImportDto below                             | 200 transient preview, no writes               |
| POST ``            | Same DTO + UUID Idempotency-Key                    | 201 saved batch, first 50 rows with server IDs |
| GET `/:id`         | Batch ID                                           | 200 summary, no candidates                     |
| GET `/:id/rows`    | page=1, limit=20, max 50                           | 200 row array + standard pagination meta       |
| POST `/:id/commit` | CommitImportDto + UUID key                         | 200 completed action with per-row results      |
| POST `/:id/retry`  | expectedRevision, rowIds (1–100 unique) + UUID key | 200 completed retry                            |

HTTP success:true means an action returned results, not that every row committed.
Inspect data.status/counts/rows. Invalid preview rows remain response data.
Structural CSV/DTO errors use the existing 400 validation envelope with stable
error.details[].codes. Malformed JSON/UTF-8: 400; unsupported/compressed transport:
415; byte/row cap: 413; missing/foreign batch: 404; stale revision/hash/key/decision/
state: 409. Existing auth 401/403/503 applies. No new public exception type.

## Input, validation and preview

Preview/create body, synthetic self-authored fixture:

```json
{
  "schemaVersion": 1,
  "duplicatePolicy": "REVIEW",
  "sourceDeclaration": {
    "kind": "SELF_AUTHORED",
    "provider": "Internal author"
  },
  "target": {
    "newTopic": {
      "slug": "local-import-example",
      "title": "Local import example",
      "description": "Self-authored local test content",
      "cefrLevel": "A1"
    }
  },
  "input": {
    "format": "CSV",
    "csv": "headword,meaningVi,cefrLevel\napple,quả táo,A1\n"
  }
}
```

JSON alternative: `input:{format:"JSON",rows:[{headword:"apple",meaningVi:"quả táo",
cefrLevel:"A1"}]}`. Rows are an array, not a second JSON string. Exactly one input
property matching format, and one target: topicId or newTopic (AdminTopicCreateDto,
including optional displayOrder). Existing target must be DRAFT. Slug collisions
never become updates. Sense CEFR must match target; all seven levels are accepted.
Source provider max 255 chars, optional attribution max 2,000. LICENSED/evidence/
row provenance are rejected pending server rights verification. Assertions are not
certification. No source/reference fields are invented in core content models.

CSV supports BOM, LF/CRLF, quoted commas, escaped quotes and multiline quoted
cells. Required unique headers: headword, meaningVi, cefrLevel. Optional: ipa,
partOfSpeech, definitionEn, exampleSentence, exampleTranslationVi, clientRowId.
Unknown/duplicate headers, unequal cell counts, malformed quotes, empty/header-only
input and cells over 2,000 chars reject the file. Unknown JSON row fields become
blocking diagnostics; unknown DTO fields are rejected. Nulls/numbers/nesting are
never coerced to strings. Strings are trimmed/NFC, never silently truncated.
Invalid surrogates/replacement/control characters (except tab/CR/LF) are rejected.
There is no formula evaluation/export or provider/media URL ingestion.

Field caps in conservative UTF-16 code units: headword/meaning 255, IPA 120, POS
60, definition/examples 500. clientRowId is 1–64 ASCII letters/digits/underscore/
hyphen; omitted IDs use row_N. Duplicate client IDs can be staged as INVALID for
inspection; execution always uses unique server IDs/ordinals. rowNumber is 1-based
data record, excluding CSV header; quoted newlines do not increment it. JSON uses
array index+1. DB uniqueness/collation remains authoritative.

Preview/create data: inputHash, previewHash, policyVersion, status, summary
`{total,valid,warnings,invalid,duplicates}`, first 50 rows, truncated. Create adds
batchId/revision/statusUrl and server row IDs. Paginate saved rows for the rest.
Valid/invalid partition total; warnings counts rows with warnings and overlaps
valid/invalid; duplicates counts rows with file/entry/sense matches. MEDIA_MISSING
warns on every text row; import never claims publication/Learning readiness.

Example row diagnostic (other row fields omitted):

```json
{
  "rowNumber": 2,
  "status": "INVALID",
  "candidate": { "headword": "pear", "meaningVi": "quả lê", "cefrLevel": "A3" },
  "diagnostics": [
    {
      "field": "cefrLevel",
      "code": "INVALID_CEFR",
      "message": "Choose a supported CEFR level.",
      "severity": "ERROR",
      "stage": "VALIDATE",
      "retryable": false
    }
  ]
}
```

Other stable codes: REQUIRED_FIELD, INVALID_TYPE, INVALID_FIELD, UNKNOWN_FIELD,
DUPLICATE_ROW_ID, DUPLICATE_IN_FILE, CEFR_MISMATCH, ENTRY_EXISTS, SENSE_EXISTS,
IPA_CONFLICT, ARCHIVED_ENTRY, MEDIA_MISSING. ERROR blocks selecting a row; WARNING
can be accepted with explicit confirmation. No raw-file/SQL excerpts in errors.

## Commit and duplicate decisions

Use saved batch hash/server row IDs. Commit reparses frozen candidates and checks
current topic/entry/sense in each row transaction. Hash binds stored input/target/
validation snapshot, not a DB lock; DB drift becomes a rejected action/failed row.
Object key ordering does not change request hashes. Edits need a new batch.

```json
{
  "expectedRevision": 1,
  "previewHash": "<64 lowercase hex characters from saved batch>",
  "decisions": [
    {
      "rowId": "<server row ID>",
      "action": "CREATE",
      "confirmSourceRights": true,
      "confirmCefr": true,
      "confirmedFields": ["headword", "meaningVi", "cefrLevel"]
    }
  ]
}
```

1–100 unique decisions; at least one CREATE/REUSE. Confirm every supplied content
field, including optional fields. Current DB actor and server action time record
assertions; reviewer/role/status/score cannot be submitted. Unselected rows become
SKIPPED. Explicit SKIP accepts optional reason (255 chars).

04N clarification: the100 cap counts **all explicit decisions including SKIP**,
not just CREATE/REUSE. A500-row source is within the input-row cap but a453CREATE/
47SKIP commit plan exceeds the decision cap; omitting SKIP still leaves453>100.
Unselected rows are permanently skipped when this batch freezes, not left for a
second commit. Topic capacity remains100; do not silently truncate/split/recommit
the batch. See [04N backend audit](./BULK_IMPORT_04N_A_BACKEND_VALIDATION_AUDIT.md).
DTO errors retain the existing envelope/field paths; reviewed `arrayMaxSize` and
`equals` constraint codes now survive safe sanitization (previously `invalid`).
Input schema, limits, consent requirements, statuses and idempotency are unchanged.

- CREATE without entryId creates DRAFT entry/sense. Distinct senses for a new
  headword in one batch share that batch-created entry.
- Existing entry requires explicit entryId on CREATE to add a DRAFT sense. Its
  spelling/IPA/audio/status is never changed. Conflicts require editorial review.
- Existing `(entryId,cefrLevel,meaningVi)` requires REUSE with entryId/senseId, or
  SKIP. REUSE checks all supplied fields; no overwrite or implicit restore.
- Existing association is REUSED no-op, preserving order/note. New associations
  append after max displayOrder (cap 100,000). Topic max 100 is checked per row
  under serializable transactions; capacity failures appear in partial results.
- File tuple collisions use conservative case/accent-insensitive comparison.
  Keep one representative and skip duplicates. DB uniqueness is the final check.

New topic, selection freeze and action receipt are atomic. If all rows fail, an
empty DRAFT topic can remain and is reported by topicId. Each row transaction
includes content/link/result/audit. Serializable/unique contention is retried twice
internally; no file-wide transaction/network calls. No media approval/publication.

## State, idempotency, retry and retention

Batch: NEEDS_REVIEW/PREVIEW_READY → RUNNING → SUCCEEDED/PARTIAL_FAILED/FAILED.
Revision starts at 1, increases once per new action. Rows:
INVALID/NEEDS_REVIEW/READY → QUEUED or SKIPPED → COMMITTED_DRAFT/REUSED/FAILED.
Status counts sum to totalRows. Settled progress includes failed selected rows.
No remaining failures means SUCCEEDED; mixed success/failure means PARTIAL_FAILED;
only failures means FAILED. Skipped rows never count as committed content.

Example response data (other view fields omitted):

```json
{
  "batchId": "example-batch",
  "status": "PARTIAL_FAILED",
  "revision": 2,
  "counts": { "totalRows": 3, "COMMITTED_DRAFT": 1, "FAILED": 1, "SKIPPED": 1 },
  "progress": { "selectedRows": 2, "settledRows": 2 },
  "topicId": "example-draft-topic",
  "mediaStatus": "NOT_REQUESTED",
  "allowedActions": ["RETRY"]
}
```

Rows include result entryId/senseId/topicId/associationCreated/entryCreated;
paginated reads include candidate/decision/diagnostics/attempts/retryable. Batch
view includes phase/policyVersion/previewHash/timestamps/allowedActions.

Create keys are unique per owner; commit/retry keys per owner-scoped batch and
operation. Same key/hash returns saved data/original HTTP status (request ID is
per request). Changed payload returns IDEMPOTENCY_CONFLICT. Different key cannot
recommit a frozen batch. Receipts survive restarts; input hash is not global unique.

Action lease is 60 seconds, renewed/fenced inside every row transaction. Concurrent
replay returns ACTION_RUNNING. After interruption resend **same operation/body/key
after lease expiry**: only QUEUED rows resume; committed effects do not repeat.
There is no automatic worker. Keep original key/body securely while pending; new
keys cannot take over unfinished actions. GET status remains usable.

Retry: `{"expectedRevision":2,"rowIds":["<failed row ID>"]}`, new UUID key for a
new action. Only transient DB failures with fewer than three persisted attempts
are retryable. Completed/skipped IDs are ignored. Semantic/capacity/rights/CEFR
conflicts need a corrected new batch. Retry never edits input or resets budget.
Success clears prior COMMIT errors but retains validation warnings. Revoked ACTIVE
ADMIN stops writing; recovery requires the same authorized owner.

MVP preserves batches/rows/receipts: **no automatic purge**, preventing keys from
outliving deleted results. Raw CSV/binaries are not retained; normalized self-authored
candidates/assertions are durable. Reviewed retention cleanup and deployment-wide
admission/rate quotas remain release follow-ups. No proposed seven-day deletion
task is installed. Never delete receipts independently of effects.

## Local verification and limitations

express@5.2.1 is a direct dependency on the installed Nest adapter's existing
version; only a direct lockfile edge was added, offline. Its route-scoped parser
allows 4 MiB, rejects compression, verifies UTF-8 and preserves other routes' default
limits. No new env/deployment setting. Frontend studio remains the existing mock.
No live providers/R2/browser verification; no latency/load guarantee for the caps.

Follow LOCAL_DATABASE.md's guarded fresh-suffix workflow, never production,
db push/reset or the user's development DB. This task retained schema
`vocastep_learning_engine_test_c9d2a73e5b18`, loopback MariaDB 10.4.32, migration
history with empty application tables after cleanup; not MySQL 8.4 certification.

```powershell
# Process-only isolation; .env unchanged, media storage disabled.
$env:NODE_ENV = 'test'
$env:MEDIA_STORAGE_PROVIDER = 'disabled'
pnpm --filter @vocastep/api test
pnpm --filter @vocastep/api test:e2e
pnpm --filter @vocastep/api lint
pnpm --filter @vocastep/api typecheck
pnpm prisma:validate
pnpm prisma:check-migration
# Only after verifying this isolated schema belongs to this task:
$env:VOCASTEP_LEARNING_TEST_DATABASE = 'vocastep_learning_engine_test_c9d2a73e5b18'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED = $env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

On a fresh machine choose a new permitted suffix and follow create → migrate →
status → test. content-import.db-spec.ts includes a local HTTP CSV preview/create/
commit/results smoke, random test-only ADMIN fixtures and exact-ID cleanup. No
seeded admin/default password/browser credentials are required.

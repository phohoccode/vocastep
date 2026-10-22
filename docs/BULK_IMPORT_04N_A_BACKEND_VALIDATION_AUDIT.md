# Bulk Import04N-A — backend validation audit

## Revalidation at main/507e811 — 2026-10-22

The user supplied Prompt04N-A again. The existing runtime fix and regression tests are already present in this revision. This section records the new verification; the original investigation below remains historical evidence. Initial working tree was clean, with one worktree at E:/Project/VocaStep. This pass changes only this report; no additional backend defect was demonstrated and no source, frontend, schema, migration or real environment file was changed.

Current source still enforces **1..100 explicit decisions, including SKIP**, and `buildImportDecisions` still includes SKIP before the local `DECISION_LIMIT_EXCEEDED` guard. Thus 453 CREATE +47 SKIP is not a valid policy-sized commit. The existing safe validation mapper preserves `arrayMaxSize` and `equals`; the retained HTTP and real DB regressions verify their field paths, confirmations, stale state, replay, authorization and DRAFT behavior.

The frontend has changed since the original audit: `admin-errors.ts` now specifically maps `DECISION_LIMIT_EXCEEDED`/`arrayMaxSize` to a meaningful reason and `decisions` field error. Therefore the original generic-error mapping described below must not be read as the current frontend implementation. A remaining source mismatch for Gemini to verify is that the confirmation UI counts CREATE+REUSE against100, while the request builder and backend count explicit SKIP too. Selecting100 CREATE among500 source rows still builds500 explicit decisions with the current builder. Do not infer that the frontend suggestion to select fewer active rows alone produces a valid request. A deliberate policy-sized request may omit unselected rows only with clear disclosure that they become permanently SKIPPED. No browser/Next proxy test or original screenshot Network trace was captured by this backend pass.

Fresh results, all exit0 unless stated otherwise:

| Check | Command | Observed result |
| --- | --- | --- |
| Unit | `pnpm --filter @vocastep/api exec jest --runInBand` | PASS:33 suites,416 tests;11.660s |
| HTTP with isolated process configuration | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand` | PASS:19 suites,726 tests;32.260s, with `NODE_ENV=test` and `MEDIA_STORAGE_PROVIDER=disabled` |
| Guarded database identity/history | `pnpm db:status:learning-test` | PASS: loopback MariaDB10.4.32, dedicated `vocastep_learning_engine_test_f04a38c912b7`, eleven migration checksums, empty application tables before writes |
| Full real DB regression | `pnpm db:test:learning-test` | PASS:91 tests,0 failed/skipped/cancelled;55.659s; includes both04N regressions and all13 import DB tests; exact fixtures removed and migration history intact afterward |
| Lint | `pnpm --filter @vocastep/api lint` | PASS, zero warnings |
| Typecheck | `pnpm --filter @vocastep/api exec tsc --noEmit` | PASS |
| Build | `pnpm --filter @vocastep/api build` | PASS, Prisma7.10.1 generation and Nest build |
| Live browser/Next proxy/production/external providers | Not invoked | NOT RUN; outside this backend verification |

The first HTTP invocation inherited local media configuration and failed during application bootstrap: `MEDIA_PUBLIC_BASE_URL` did not meet the HTTPS gateway rule under the test runtime (15 suites failed,4 passed;667 failed,59 passed;22.596s). The corrected invocation above explicitly disabled storage in the test process, as required by the existing report's test setup, and all726 tests passed. This was an environment precondition, not evidence of an import DTO defect; no `.env` was edited. HTTP tests use actual Nest guards/DTO/filter and mocked persistence/service where configured. The DB run uses real Nest/Prisma/MariaDB with synthetic self-authored fixtures, disabled external storage and the same explicit test-schema confirmation documented below. Simulated500/503 cases intentionally log safe diagnostics.

**Current conclusion: BACKEND OK — existing diagnostic fix verified; no additional runtime change needed.** The453/500-decision plan remains correctly rejected. Frontend request/count alignment and browser acceptance remain Gemini-owned and unverified here. No commit, push, deploy, production write, reset or drop was performed.

---

2026-10-22 Asia/Saigon. Initial Git: main/85b43a2, one worktree E:/Project/VocaStep. Existing modified frontend `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` belongs to parallel work; Codex does not edit/revert/format it. No commit/push/deploy, schema/migration/env change, production or provider writes.

## Early handoff to Gemini — verified source, not browser inference

`use-bulk-import-studio.ts:handleExecuteCommit` maps all persisted rows through `import-logic.ts:buildImportDecisions`, **including SKIP**, then throws local `ApiClientError(400,DECISION_LIMIT_EXCEEDED,message)` when decisions.length>100, before calling adminImportApi.commit. For the stated500 rows,453CREATE+47SKIP yields500 decisions. Even omitting47SKIP leaves453>100. Two checked checkboxes do not lift the limit. The shared translateAdminError status400 branch replaces summary with generic validation copy and only builds reasons from details; this local error has details[]. Thus the observed empty generic validation text is reproducible from this source path. Historical screenshot request/console trace is not supplied; no claim that its Network request was actually captured.

Separate real backend constraints: CommitImportDto1..100 total decisions; topic capacity100 senses checked during each row transaction. Do **not** raise cap, silently slice selections, auto-confirm, auto-publish or repeatedly commit the same frozen batch. Unselected saved rows become SKIPPED; selecting<=100 is a deliberate user choice, not a way to eventually append all453 through repeated commits. More than100 senses requires an explicit product/workflow decision across topics, not a backend loophole.

Reproduction via actual Nest HTTP DTO/filter with mocked ImportService:500-decision body is400 before service with field decisions. Proven backend diagnostic gap: arrayMaxSize and Equals(true) were sanitized to `codes:["invalid"]`/generic Invalid value; nested confirmation field paths were preserved. Three new regression assertions failed with precisely invalid vs arrayMaxSize/equals. Minimal fix allowlists just these two static constraint codes/messages in existing validation mapper; **all accepted inputs, route/body shape, caps, status codes and domain rules unchanged**. Error details codes improve additively; Gemini must tolerate/display arrayMaxSize and equals. This diagnostic fix cannot remove the client-side453/500 selection blocker.

## Exact unchanged request contract

Base `/api/v1/admin/content-imports`: POST `/preview`200 transient/no writes; POST base201 saves batch+rows with UUID Idempotency-Key; GET `/:id`200 status; GET `/:id/rows?page=1&limit=50`200 all-page reads; POST `/:id/commit`200 and `/:id/retry`200 with UUID Idempotency-Key. Current ACTIVE ADMIN/trusted write Origin; owner-only saved batch. No invented targetTopicId/acknowledgment/preview-token/counts fields.

Preview/create: `{schemaVersion:1,duplicatePolicy:"REVIEW",sourceDeclaration:{kind:"SELF_AUTHORED",provider,attribution?},target:{topicId}|{newTopic:{slug,title,description?,cefrLevel,displayOrder?}},input:{format:"JSON",rows:[...]}}` or `{format:"CSV",csv}`. Exactly one target/input format. Existing topic must be DRAFT; a new topic is created as DRAFT during freeze, not preview/staging. Source2MiB/1000 data rows, body4MiB, row page max50.500 input rows are within source-row limit if byte/cell rules met, not500 commit decisions.

Commit synthetic example (server-issued IDs/hash are placeholders, credentials omitted):

```json
{
  "expectedRevision": 1,
  "previewHash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "decisions": [
    {
      "rowId": "server-row-id",
      "action": "CREATE",
      "confirmSourceRights": true,
      "confirmCefr": true,
      "confirmedFields": ["headword", "meaningVi", "cefrLevel"]
    }
  ]
}
```

expectedRevision integer>=1 (not a numeric string), previewHash lowercase64hex of saved batch;1..100 unique server rowIds matching actual batch, action CREATE/REUSE/SKIP. CREATE/REUSE require both actual boolean confirmations and every supplied content field in confirmedFields (allowed8 fields). REUSE additionally entryId+senseId; CREATE may entryId to add a sense but cannot senseId. SKIP may reason<=255, no confirmations required; omitted rows are skipped. IDs max30 allowed letters/digits/_/-. No root consent/count/row-count/version token field. Stale hash/revision409; no time-expiring preview token exists. Retry `{expectedRevision,rowIds:[...]}`1..100 with new key, only transient failed rows with attempt budget. Same action/body/key replays stored result; changed body/key semantics conflict, not a new commit on a frozen batch.

After diagnostic patch, actual HTTP examples:

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "decisions",
        "codes": ["arrayMaxSize"],
        "messages": ["Exceeds the allowed number of items."]
      }
    ]
  },
  "requestId": "import-http"
}
```

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "decisions.0.confirmCefr",
        "codes": ["equals"],
        "messages": ["Must match the required value."]
      }
    ]
  },
  "requestId": "import-http"
}
```

Nested DTO indices are zero-based positions in submitted decisions; service conflicts `rows.N.decision` refer to1-based source rowNumber and can be CONFIRMATION_REQUIRED/INVALID_DECISION/VALIDATE diagnostic. Row results have persisted ID/rowNumber/diagnostics/result. Don't invent rowId inside error.details. Missing/foreign row/batch404 can have empty details. Error envelope retains requestId/X-Request-ID. Business409 uses code CONFLICT and trusted details codes PREVIEW_STALE/REVISION_CONFLICT/etc, not a top-level business code. HTTP200 results can be PARTIAL_FAILED with row-level diagnostic, not a rejected request.

Next config uses rewrites `/api/v1/:path*`; shared client uses configured API_BASE_URL directly and safeDetails preserves field/codes/messages/requestId. No custom Next route transforming import response found. Live Next proxy/browser pass-through is Gemini-owned and not measured by backend HTTP tests. Local pre-network error has no backend requestId; distinguish it from HTTP400 with an actual request/response, business409, row-level partial result and status0/network failure. Show original local message when details is empty rather than fabricating fields.

Existing detailed contract: [BULK_IMPORT_API.md](./BULK_IMPORT_API.md).

## Trace and evidence boundaries

```text
source + target -> POST preview -> DTO/parser/target/row inspection (read-only)
-> POST create + UUID key -> durable owner batch/revision/hash + first50 server row IDs
-> GET rows pages1..N -> rowNumber decisions mapped to persisted rowId
-> confirmation UI -> local total-decision guard (500 fails here, before commit POST)
-> configured direct API URL or Next rewrite -> DTO -> commit freeze consistency checks
-> owner/active ADMIN + per-row serializable transaction -> durable row results/action receipt
-> response data.status/counts + explicit-decision rows -> GET rows for full ledger
```

Source locations at audit: frontend `import-logic.ts:203` buildImportDecisions includes SKIP at217; `use-bulk-import-studio.ts:383` handleExecuteCommit checks cap at446 and throws DECISION_LIMIT_EXCEEDED at449, actual commit call at479; shared `admin-errors.ts:372` generic400/422 summary and389 details-only reasons. No native form/schema failure was measured in the historical screenshot. These source facts identify a matching deterministic client path, **not a captured original browser request**. The backend has no trace for an invocation stopped by that local guard; the actual HTTP fixtures have requestId `import-http`/`04n-db`, not IDs from the user's screenshot.

Backend `import.dto.ts` fixes the cap at decisions100/confirmedFields8; `import.engine.ts:assertDecision` reparses frozen candidate and checks confirmations/all supplied fields, and `writeRow` rechecks current topic/entry/sense/CEFR/capacity. `import.service.ts:execute/freeze` checks owner, revision, saved hash, nonempty active selection and real row IDs before creating DRAFT topic/receipt; omitted rows become SKIPPED. `validation.exception.ts:13` now preserves the two reviewed constraints. `api-exception.filter.ts` returns validation400/trusted domain409 details rather than discarding them. Unknown validator messages/unsafe field names remain redacted; no raw file/request/connection details are newly logged.

No counts submitted by client are authoritative: root counts is unknown and rejected400; server computes counts. Array order participates in canonical request hashing, object property order is normalized. Reordering decisions with same key is changed input409. Missing/null/string revision, malformed hash, invalid decision scalar or root consent fields are400; missing server identity404; correct-shaped but unconfirmed decision409 at `rows.N.decision`. No stale-time deadline on preview hash; revision/hash drift409. The60-second lease concerns an action already running, not preview expiration. Existing interruption/resume tests cover lease recovery; don't invent a preview TTL API.

Commit action response `rows` contains only **explicitly decided** rows. Counts/progress cover stored batch. Omitted SKIPPED rows are available via GET rows, not necessarily in the action response; use persisted rowId/rowNumber rather than array index to correlate decisions/results. Row decisions need not follow source order; all IDs are validated and DB reads sort by rowNumber. The request key/body must remain unchanged after an uncertain outcome; don't rebuild a newly filtered/reordered plan for replay.

## Files and compatibility

| Codex file                                            | Change                                                                                                                              |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| apps/api/src/common/http/validation.exception.ts      | Two static allowlist entries: arrayMaxSize and equals; no input validation relaxation                                               |
| apps/api/src/common/http/validation.exception.spec.ts | Three security/regression tests retaining static diagnostics and redacting arbitrary validator text/property names                  |
| apps/api/test/content-import.e2e-spec.ts              | 16 new cases for500-row cap, false/null/string/number confirmations, malformed/missing input and invented count/root-consent fields |
| apps/api/test/content-import.db-spec.ts               | Two real HTTP/Prisma regressions:500-row lifecycle/limits/idempotency/capacity, and missing entities/CEFR/partial results           |
| docs/BULK_IMPORT_API.md                               | Clarify explicit SKIP counts, frozen-batch semantics, unchanged limits and additive diagnostic codes                                |
| docs/BULK_IMPORT_04N_A_BACKEND_VALIDATION_AUDIT.md    | Evidence/contract/error handoff and verification                                                                                    |

No controller/service/import engine/schema/migration/policy/default-limit changes. Source/body schema and status/envelope stay compatible. **Diagnostic-code addition for Gemini:** old `error.details[].codes=["invalid"]` for these constraints becomes `arrayMaxSize` or `equals`, with static safe English messages. Field path/envelope unchanged. This shared mapper also improves other existing DTOs using the same constraints; full API suites verify existing consumers. Unknown constraints continue to return invalid. No frontend file authored/formatted/restored by Codex; the modified studio JSX was present initially and continued changing independently.

## Current-task commands and results

All tests used synthetic self-authored fixtures, `NODE_ENV=test`, `MEDIA_STORAGE_PROVIDER=disabled`. HTTP suite uses real Nest guards/DTO/filter with mock import service/auth persistence; DB suite uses actual Nest/Prisma/MariaDB, no binary/provider/browser work. This run revalidated exact isolated loopback target/history/empty app tables before writes. No development/production reset, DROP, TRUNCATE or guessed DB URL.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

| Check                                                          | Actual command/evidence                                                                                                      | Result                                                                                                        |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Red regression before runtime fix                              | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand --testPathPatterns=content-import.e2e-spec` | **FAIL expected**3 new assertions; actual codes invalid rather than arrayMaxSize/equals,20 existing pass      |
| Targeted after mapper fix                                      | Same command                                                                                                                 | **PASS**23 tests at that stage,2.321s, exit0                                                                  |
| Unit/security/engine                                           | `pnpm --filter @vocastep/api exec jest --runInBand`                                                                          | **PASS**33 suites/416 tests,9.303s, exit0                                                                     |
| Full API HTTP/DTO/auth/error regression                        | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand`                                            | **PASS**19 suites/726 tests,28.469s, exit0                                                                    |
| Guarded DB status                                              | `pnpm db:status:learning-test`                                                                                               | **PASS**127.0.0.1:3306 isolated schema; MariaDB10.4.32; eleven migration checksums complete; app tables empty |
| Full DB regression                                             | `pnpm db:test:learning-test`                                                                                                 | **PASS**85 tests,0fail/skip/cancel,39.933s, exit0; fixture rows removed; migration checksums/history intact   |
| Lint                                                           | `pnpm --filter @vocastep/api lint`                                                                                           | **PASS** exit0 after final assertion cleanup, max-warnings0                                                   |
| Typecheck                                                      | `pnpm --filter @vocastep/api exec tsc --noEmit`                                                                              | **PASS** exit0 after final code/test correction                                                               |
| Build                                                          | `pnpm --filter @vocastep/api build`                                                                                          | **PASS** Prisma7.10.1 generate + Nest build, exit0                                                            |
| Formatting/whitespace                                          | Scoped Prettier and git diff --check                                                                                         | **PASS** exit0; scoped source + report Prettier and git diff --check                                          |
| Real Next rewrite → Nest error pass-through                    | Gemini-owned deployment/browser path                                                                                         | **NOT RUN**; source inspected, no custom import-response transformer found                                    |
| Native form behavior / screenshot Network trace / fixed UI E2E | Gemini-owned04N-B                                                                                                            | **NOT RUN by Codex**; no historical HAR/console trace supplied                                                |
| External providers/R2/production/MySQL8.4                      | Not required for this diagnostic fix                                                                                         | **NOT RUN**; actual integration evidence is local MariaDB                                                     |

The first expanded DB run with one new500-row case passed84 tests. Adding the missing-entity case initially failed because the **test** indexed the commit action rows as if omitted SKIP rows were included. Bounded diagnostics confirmed PARTIAL_FAILED counts and CEFR detail; corrected lookup by persisted rowId, not runtime behavior. One temporary diagnostic iteration had a TypeScript error from intersected row-array types; it performed no DB test. Removed diagnostic logging and fixed test projection type. Focused command below then passed the missing-entity case (1test,6.977s):

```powershell
# Same verified target/confirmation above; no credentials printed.
$env:VOCASTEP_DB_MODE='learning-test'
$env:TS_NODE_PROJECT='tsconfig.db.json'
pnpm --filter @vocastep/api exec node --test '--test-name-pattern=04N: identifies' --require ts-node/register test/content-import.db-spec.ts
```

Negative full HTTP tests intentionally emit safe500/503 logs for simulated failures; these don't indicate failing suites. Import4xx use structured envelopes and request IDs, not raw input dumps. Runtime/schema unchanged after the successful build; later edits were tests/docs only.

## Required behavior matrix and measured scope

| Requirement                            | Current evidence                                                                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 500 rows /453CREATE /0REUSE /47SKIP    | Real API preview/stage accepts500 valid synthetic A1 rows, no domain writes;500 explicit decisions400 arrayMaxSize, also453 without SKIP400; source-row cap is1000, decision cap100                         |
| Valid policy-sized plan                | Same staged500-row batch, deliberate100CREATE request succeeds,400 omitted rows SKIPPED; exactly100 DRAFT entry/sense/link records and one DRAFT topic, no publication                                      |
| Confirmations                          | Valid true/true accepted; false/null/string/number/empty scalar400 at exact nested field/equals; omitted rights/CEFR or incomplete confirmedFields409 CONFIRMATION_REQUIRED                                 |
| Stale/expired preview                  | Stale hash409 PREVIEW_STALE, revision409 REVISION_CONFLICT; preview expiration **NOT APPLICABLE**, no expiry token; action-lease resume verified by retained DB tests                                       |
| Row/target/entity/CEFR integrity       | Missing row/topic404; selecting invalid CEFR409 rows.1.decision/CEFR_MISMATCH; missing entry/sense yields200 FAILED/PARTIAL_FAILED with row diagnostic ROW_CONFLICT, no duplicate effects                   |
| Counts/identity/order                  | Client counts/unknown root fields400; all500 server row IDs read across10 pages; response matched by row ID; changed decision order with same key409                                                        |
| CREATE/REUSE/SKIP/errors/partial retry | Existing real DB tests keep exact REUSE/no overwrite, file duplicate/invalid skip, synthetic transient failure/retry budget and partial rows; new mixed case covers invalid row omitted and partial failure |
| Replay/double submit                   | Concurrent same body/key returns saved200 or ACTION_RUNNING409; subsequent same body/key200 exact result, changed body/key replay409; domain counts unchanged after settled replays                         |
| Topic100 capacity/readiness            | Additional valid row against full100-sense topic returns200 FAILED + TOPIC_CAPACITY_EXCEEDED; entry/sense/link transaction rolls back; DRAFT/publication quality gate remains                               |
| Preview/staging purity/auth            | No topic/entry/sense/link writes before commit, durable operational batches only; full retained tests enforce owner ACTIVE ADMIN, forged roles denied, trusted Origin, revoked actor stopped                |
| Error delivery                         | Actual Nest HTTP code/field/details/requestId verified; live proxy/browser chain remains Gemini verification, not inferred from backend success                                                             |

## Risks and Gemini next actions

Show local DECISION_LIMIT_EXCEEDED/EMPTY_SELECTION message even when details is empty; distinguish local validation from actual HTTP status and preserve backend field/codes/messages/requestId. Validate aggregate selection before confirmation, including explicit SKIP. Do not silently discard decisions, auto-tick consent or split frozen batches. UI can omit SKIP only if it clearly explains unselected rows will permanently become SKIPPED;453 active rows still cannot fit100 or one topic. Rights/CEFR declarations remain explicit.

Retain pending key and canonical body on network uncertainty; same operation/body/key for replay, GET status/rows for reconciliation, no automatic new key for lost response. Distinguish completed HTTP200 partial results from DTO/business failures, show per-row diagnostics/identity and retry only server-authorized transient failures. Map response rows by IDs and load full ledger. Verify real browser confirmation error copy and Next proxy4xx with both checked/unchecked confirmations; native constraints and screenshot behavior still require04N-B evidence.

**BACKEND FIXED — diagnostic precision only; FRONTEND BLOCKER remains for the oversized plan and its generic error display.** Backend correctly rejects a453/500-decision plan under existing policy and accepts a deliberate valid100-decision plan. No claim that453 rows were committed, that the screenshot's exact runtime was traced or that UX/browser E2E is fixed. No additional backend contract blocker to Gemini beyond displaying the two additive safe constraint codes and honoring existing limits.

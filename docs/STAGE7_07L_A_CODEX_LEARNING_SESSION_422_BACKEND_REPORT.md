# Stage7 — 07L-A Learning-session readiness/error remediation

Date:2026-10-23. **Verdict: FIX_VERIFIED for the backend error contract and shared
readiness enforcement.** The historical `describing-materials`422 cannot currently
be reproduced: authorized read-only checks find no such local topic and both
running public endpoints return404. Its historical data cause remains unverified;
this report does not invent missing media or claim full-system/browser GO.

## 1. Snapshot and ownership

- `E:\Project\VocaStep`, branch `main`, HEAD
  `8a715c8811d958dec70ec2c8b9768613d6c457e4` at start/end.
- Initial dirty API work from07K: `media-enrichment.service.ts`, `provider-http.ts`,
  `wikimedia.provider.ts`, `test/media-enrichment.db-spec.ts`; untracked provider
  unit files. Initial web work: image-discovery/TTS panels, media API/contracts,
  admin fixtures/media tests and untracked wikimedia-picker journey. Initial docs:
  Stage5 media contract and untracked07K-A report. All preserved.
- Own runtime changes: `src/learning/learning.engine.ts`, `learning.service.ts`,
  `learning.controller.ts`, `learning.swagger.ts`, new `learning-readiness.error.ts`,
  and narrowly typed handling in `src/common/http/api-exception.filter.ts`.
- Own tests: new `src/learning/learning-readiness.spec.ts`, extended
  `test/learning.e2e-spec.ts`, `test/learning.db-spec.ts`, and the expected public
  Swagger route list in `test/swagger.e2e-spec.ts`. Own docs: this report and
  [STAGE7_07L_A_LEARNER_ERROR_CONTRACT.md](./STAGE7_07L_A_LEARNER_ERROR_CONTRACT.md).
- Read root/nested AGENTS, README, design/resource rules, package scripts,
  Learning/Classroom/Assignment contracts,07E/07F and current07K remediation, then
  actual source/Prisma/harness. Historical counts are not fresh test evidence.
- No web edit, dependency/schema/migration/seed/env change, content publication or
  media approval. No commit/push/deploy. Gemini concurrently edits learner error,
  API/client/journey files and media UI; these are outside Codex's changes.

## 2. Actual route, rejection stage and rules

Frontend `features/learning/topic-learning-entry.tsx:28` calls
`api.createLearningSession`, which POSTs `/api/v1/learning/sessions` with
`{topicSlug,targetLevel?}` using authenticated Bearer flow. Success is200, not201.
`targetLevel` is optional, must be a supported enum and match Topic.cefrLevel.
STUDENT-only guard checks active DB identity; caller JWT role claims or body
identity fields are not authority. Writes retain trusted Origin/Fetch Metadata.

| Path/stage             | Current source and behavior                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Controller/guards      | `learning.controller.ts:35`, POST `:55`; AuthEnabledGuard→AccessTokenGuard→LearnerGuard→AuthOriginGuard                                  |
| DTO                    | `learning.dto.ts:26`; bounded lowercase slug, optional matching CEFR; unknown identity/score fields400                                   |
| Topic lookup           | `learning.repository.ts:41`; effective PUBLISHED + publishedAt<=now only; draft/archived/future/missing all404                           |
| Create/resume          | `learning.service.ts:220`; validate target level, evaluate snapshot before active-session reuse or new create                            |
| Authoritative snapshot | `learning.engine.ts:164`; same publication/content/asset rules as before, now typed rejection reasons                                    |
| Preflight              | service `:202`, engine `learningReadiness :287`; calls that exact snapshot validator and catches only its domain exception               |
| Error serialization    | `api-exception.filter.ts:57,103`; recognize LearningTopicNotReadyException only; preserve code/message/safe existing details shape       |
| Persistence            | existing short Serializable transaction/retry budget in repository `:103`; failed create never commits a session/attempt/question/answer |

Before the patch, engine branches at HEAD lines174,182,190,206,212,220,223,242
all threw unadorned UnprocessableEntityException. They included missing publication,
publication quality, unpublished linked content, insufficient distinct playable
items and game-media restrictions. The filter's generic422 mapping necessarily
erased their meaning into UNPROCESSABLE_ENTITY / empty details. This defect was
reproduced with an HTTP test before changing the runtime implementation.

Publication is deliberately weaker than learning readiness. Catalogue counts
published same-level senses, not usable activities. PublicationService checks
editorial text/CEFR/links and approved review/rights/media metadata. Learning also
requires published Entry/Sense records, at least5 distinct playable headwords,
images and audio, and safe nonrevealing media mappings. It selects at most20
questions; all five fixed activities use the selected items. Count5 alone is not
an availability promise. New real DB checks confirm vocabularyCount5 can coexist
with missing approved images and a correctly rejected session.

Admin readiness already calls contentSnapshot after its publication/status checks;
its boolean matches learner preflight and POST in the new DB matrix. No conflicting
readiness policy was found to loosen. The public catalogue/preview remains a
catalogue; it was not changed into a misleading readiness claim. No approval,
publication, media uniqueness, answer secrecy or assessment rule was bypassed.

## 3. What is established for describing-materials

Only **read operations** were performed on current local/shared data:

1. Private configured DB URL was validated in memory as loopback MySQL protocol,
   port3306, exact `/vocastep_dev`, no query/fragment. SELECT DATABASE(),VERSION(),
   @@port confirmed vocastep_dev /10.4.32-MariaDB before a bounded exact-slug query.
   The query returned no `describing-materials` Topic, so no Topic ID, publication,
   sense/media relation or readiness reason for that historical row can be stated.
2. GET `http://localhost:3001/api/v1/topics/describing-materials` returned404
   NOT_FOUND, requestId `c6cff9f1-8e50-4c1c-914b-96d06ebe0d22`.
3. GET through `localhost:3000/api/v1` returned404 NOT_FOUND, requestId
   `ca23584b-392b-465a-848e-12220a4cb1c5`.
4. A later anonymous GET of the new readiness route on3001 returned401
   UNAUTHORIZED, requestId `8e308a7f-026d-4a67-924b-ca14c5e0d476`. This verifies its
   protected surface is active, not an authenticated live readiness result.

The direct dev query does not prove which schema a shared listener selected.
No real-user token/login, live POST/session write, student data, private media URL
or provider credential was inspected/emitted. Shared listeners were not stopped
or reconfigured. The screenshot's POST headers, principal and historical422 call
stack are unavailable; source plus isolated HTTP tests establish the actual route
and guarded behavior, not the historical browser request.

The observed description string exists in `content/content.seed.ts:61`, where
illustrative Topic and Sense records are created DRAFT. This is **CODE_ONLY
provenance**, not proof the historical topic retained that status or came from
that seed. If it were DRAFT now, existing learner lookup would yield404, not this
readiness422. No seed was run and no sample was published to make the page work.

## 4. Fix and safe business contract

Added LearningTopicNotReadyException extends the existing Nest422 type, preserving
Admin callers' existing exception handling. Code is **LEARNING_TOPIC_NOT_READY**.
Only confirmed snapshot failures produce it. Error message:

> This topic is not ready for practice. Please choose another topic or try again later.

Each `error.details` row is the existing FieldValidationError shape, with
`field:"topic"`, one enum `codes` value and one safe English `messages` value.
Reasons are deduplicated in stable order. No internal IDs, word answers, URLs,
storage/reviewer/provider/license details or private content are projected.

| Learner reason                                   | Verified source condition                                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| NOT_ENOUGH_PLAYABLE_VOCABULARY                   | Publication minimum-five check or fewer than5 distinct playable items after unchanged selection                          |
| MISSING_APPROVED_IMAGES / MISSING_APPROVED_AUDIO | PublicationService mediaRequired/reviewRequired for that media kind; includes absent/wrong-type/revoked/unreviewed asset |
| CONTENT_REVIEW_PENDING                           | Linked Entry or Sense not PUBLISHED                                                                                      |
| CONTENT_LEVEL_MISMATCH                           | PublicationService levelMismatch/invalidLevel                                                                            |
| MEDIA_NOT_READY                                  | Other checked media/public-URL/rights/storage quality issue, not necessarily missing/unapproved media                    |
| CONTENT_QUALITY_REVIEW_REQUIRED                  | Other checked editorial quality issue; no invented specific cause                                                        |
| ACTIVITY_MEDIA_NOT_READY                         | Existing opaque/unpaired/unique media/answer restrictions fail                                                           |

TOPIC_NOT_PUBLISHED exists for internal validator/Admin calls, but learner lookups
filter those topics first and return privacy-safe404. DB/config/internal errors
are never caught as readiness failures. The filter still maps unrelated raw422
to generic UNPROCESSABLE_ENTITY. HTTP tests explicitly preserve500,503 and raw422
on both POST and preflight, with requestId and no forged readiness response.

New read-only GET `/api/v1/learning/topics/:slug/readiness` reuses STUDENT guards,
TopicSlugDto, LearningService/repository transaction and **the same contentSnapshot**.
No query fields; unknown fields400. It returns200 `{topicSlug,level,learningReady,
reasonCodes,checkedAt}` with no-store/requestId. Ready→true/[], checked not-ready→
false/safe codes; private/missing→404. It creates no session or progress.

POST always revalidates in its own transaction. A ready preflight cannot authorize
later stale/revoked content. Existing valid-content snapshot changes still409;
invalid current content returns the typed422. The preflight is content eligibility,
not learner assignment/deadline entitlement or R2 object-health certification.
No remote provider/storage HEAD requests or costly per-click network checks were
introduced. A separately lost object is enforced at media delivery; metadata
preflight cannot guarantee future byte availability.

## 5. Before/after HTTP examples and compatibility

Before, same published fixture with one missing image, HTTP422:

```json
{
  "success": false,
  "message": "Request could not be processed",
  "error": { "code": "UNPROCESSABLE_ENTITY", "details": [] },
  "requestId": "learning-http"
}
```

After, HTTP422, same checked condition:

```json
{
  "success": false,
  "message": "This topic is not ready for practice. Please choose another topic or try again later.",
  "error": {
    "code": "LEARNING_TOPIC_NOT_READY",
    "details": [
      {
        "field": "topic",
        "codes": ["MISSING_APPROVED_IMAGES"],
        "messages": ["Some words do not yet have an approved illustration."]
      }
    ]
  },
  "requestId": "learning-http"
}
```

Ready fixture POST200 and concurrent resume200 have the same session ID. Selected
fields of that unchanged success DTO (IDs/title/slug are illustrative aliases;
unchanged timing/attempt fields omitted here):

```json
{
  "success": true,
  "message": "Learning session ready",
  "data": {
    "id": "fixture-session",
    "status": "ACTIVE",
    "topic": {
      "slug": "fixture-topic",
      "title": "Ready fixture",
      "level": "A1"
    },
    "completedActivities": 0,
    "totalScore": null,
    "activities": [
      { "activityType": "AUDIO_TO_WORD" },
      { "activityType": "WORD_TO_IMAGE" },
      { "activityType": "AUDIO_TO_IMAGE" },
      { "activityType": "FILL_IN" },
      { "activityType": "DICTATION" }
    ]
  }
}
```

Existing success shapes/status200 and all progress/scoring/ownership rules are
unchanged. New domain error is a semantic refinement of422, not200 success:false.
Gemini must tolerate both old generic422 and new code during deployment, localize
safe reason codes and retain status-specific401/403/404/409/500/503 handling.
Legacy422 fallback must not assert missing media. Use the learner preflight,
not an Admin endpoint, and handle an authoritative POST failure after any race.
Exact enums/messages/schema/examples are in the separate contract linked above.
No07L-B report was available at the last inventory; browser handling is not
accepted by this backend report.

## 6. Executed verification

Exact test schema before writes: **127.0.0.1:3306/
vocastep_learning_engine_test_05fa22bb0011**,10.4.32-MariaDB. Existing guard checks
exact identity,12 migration names/checksums/completion and empty application
tables. Only owned fixtures were written there. Additional direct corruptions
target exact owned IDs and restore in finally; outer fixtures clean by ownership.
No default dev database mutation, seed/reset/drop/migrate or shared-port write.
DB phases were sequential, no matching browser/test writer observed before them;
these process observations are not an inter-agent exclusive schema lock.

New DB cases compare preflight and POST for11 controlled mutations: absent image,
absent audio, DRAFT image, unpublished Sense/Entry, CEFR mismatch, unverified rights
metadata, approved image without URL, wrong image/audio relation, unusable game URL
and4-sense content. Rejections return422 with checked codes/requestId, no hidden
IDs/URLs, and **zero owned sessions/attempts/questions/answer records**. Admin
readiness boolean agrees. The ready→archive-image→POST race rejects with no session;
restoration permits concurrent create/resume of one exact stored session and all
five ordered activities. Valid changed content remains409; restoring it resumes200.
Existing suites complete all five activities with persisted authoritative results,
first-response scoring, retries, ownership and grant revocation.

| Command / check actually run                            | Result                                                                                 | Evidence tier                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| New missing-image HTTP regression before runtime fix    | exit1;1 failed/43 skipped because generic code/details                                 | HTTP_INTEGRATION red baseline                                 |
| Focused engine+reason tests                             | exit0;44 passed                                                                        | UNIT_MOCK                                                     |
| Focused full learning HTTP suite                        | exit0;51 passed                                                                        | HTTP_INTEGRATION with memory persistence                      |
| pnpm test                                               | exit0;537 tests/39 suites                                                              | UNIT_MOCK                                                     |
| pnpm test:e2e final                                     | exit0;876 tests/22 suites                                                              | HTTP_INTEGRATION; offline doubles where configured            |
| pnpm db:test:learning-test                              | exit0;121 tests/24 suites,0 skipped;77.810s; cleanup/history PASS                      | DB_REAL_LOCAL                                                 |
| Focused native07L DB tests                              | exit0;2 passed; final count-vs-readiness assertions and postflight PASS                | DB_REAL_LOCAL                                                 |
| pnpm db:status:learning-test                            | exit0 before/after relevant writes; empty/history/checksums PASS                       | DB_REAL_LOCAL pre/postflight                                  |
| pnpm media:enrichment:smoke:r2                          | exit0; real R2 staging, signed byte/PUT/finalize/replay; exact objects deleted/HEAD404 | R2_REAL_TEST; upstream Wikimedia/Google fake                  |
| pnpm typecheck; tsc --project tsconfig.db.json --noEmit | exit0 each                                                                             | API/DB harness type check                                     |
| pnpm build                                              | exit0                                                                                  | Nest/Prisma build                                             |
| pnpm lint                                               | exit0; final rerun passed after final test edits                                       | API lint                                                      |
| Scoped Prettier / git diff --check                      | exit0; scoped final checks passed                                                      | Own files only                                                |
| Shared topic GETs / dev topic lookup                    | 404/absent, no writes                                                                  | Read-only local runtime evidence, not screenshot reproduction |
| Real browser07L-B / paid provider                       | NOT_RUN by Codex                                                                       | No browser/full-system claim                                  |

The first complete HTTP run passed875/876: the new endpoint was absent from the
global Swagger expected-route inventory. Updating that inventory (and the focused
learning route count7→8) resolved it; final876/876 passed. A new unit secrecy check
initially treated the literal allowed field name `topic` as a hidden Topic ID;
that mistaken assertion was corrected, without relaxing any runtime rule. The
new DB test's activity property was corrected to the actual `activityType` DTO
before execution. Failed attempts are disclosed, not counted as passes.

Storage smoke honored existing explicit R2 test-prefix opt-in before disabling
unscoped default storage and injecting a run-scoped adapter. Cleanup only used
exact object ledger entries and owned DB IDs. Provider traffic in this smoke was
fake; no paid external call, real student data, credential/cookie/signed URL output
or bucket-wide delete. This checks regression of storage plumbing, not readiness
of the historical describing-materials media.

## 7. Issue register, verdict and next actions

| Priority | Finding                                                                     | State / next action                                                                                                                                                |
| -------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P0       | No new authorization/assessment bypass identified within tested scope       | Existing role/ownership/publication gates retained and regression run                                                                                              |
| P1       | Expected readiness422 lost all domain meaning                               | FIX_VERIFIED: typed error, stable checked reasons, sanitized shape and no-writes proof                                                                             |
| P2       | Count/publication confused with complete activity readiness                 | Backend preflight and exact POST share validator; Gemini must integrate/display it                                                                                 |
| P2       | Historical describing-materials cause not observable in current local state | UNVERIFIED: current404/absent; obtain historical request/runtime/topic identity through authorized support if still reproducible; do not seed/publish a substitute |
| P3       | Deployment may briefly mix old/new422 contracts                             | Gemini compatibility fallback and requestId support handoff documented                                                                                             |

**FIX_VERIFIED** for this backend remediation. Ready content still creates/resumes
and completes normal learning; unsafe content now rejects transparently. The
historical row diagnosis and07L-B browser acceptance remain explicitly separate.
No editorial state was changed to satisfy a green test, and no full-system GO is
claimed from API/DB/R2 checks.

# Stage 7 — 07I-A Teacher assignment topic backend verification

Date: 2026-10-22. **BACKEND_FIX_VERDICT = CONDITIONAL** for the reported dialog
incident. The existing backend contract works in actual HTTP/Prisma/MariaDB tests;
no production backend defect was reproduced. The frontend loading/empty and CEFR
selection defects below still require Gemini's 07I-B changes and browser proof.
This report does not claim the visible dialog is fixed or Stage 7 is accepted.

## 1. Snapshot and boundaries

- Repository `E:\Project\VocaStep`, branch `main`, HEAD
  `56e57929110489062a3160dbd8bef1f3f6e9788d` at start and end.
- Read the supplied 07I-A attachment, root AGENTS, README, UI design/resource rules,
  API manifests, assignment/classroom/learning contracts, current controllers,
  guards, DTOs, services, repositories, schema and guarded DB harness. Consulted
  Stage 6/7 backend acceptance evidence as history, not current test results.
- Existing dirty API files at start: `api-exception.filter.ts`,
  `import.engine.spec.ts`, `import.engine.ts`, `import.repository.ts`,
  `content-import.db-spec.ts`, `contract-fixture.ts`, `contract.e2e-spec.ts`.
  Existing dirty web files: `next.config.ts`, `admin-studio.tsx`,
  `batches/batch-detail.tsx`, `review-queue/review-queue.tsx`, `admin-api.ts`,
  `admin-types.ts`, `batch-workflows-core.spec.ts`, `enrichment-core.spec.ts`.
  Existing untracked files: web `stage7-final-real-browser-e2e.cjs` and reports
  07A/B/C/D/E/F. All preserved; no web edits or Gemini report edits.
- This task adds `apps/api/test/assignment-topic-picker.db-spec.ts`, registers it
  in `test/run-db.ts`, extends `test/content.e2e-spec.ts` and
  `test/assignment.e2e-spec.ts`, and clarifies `docs/ASSIGNMENTS_API.md` plus this
  report. No runtime route, guard, service, schema, migration, seed, package,
  environment, storage or provider change was justified or made.
- No commit, push or deployment. Shared browser/API listeners and the user's
  current dev database were not used for writes or stopped/reconfigured.

## 2. Actual source → HTTP → database path

| Concern             | Source evidence                                                                 | Actual behavior                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Topic list route    | `apps/api/src/content/content.controller.ts:31`                                 | GET `/api/v1/topics`, public, existing suitable catalogue; Teacher needs no Admin permission                                                   |
| Query validation    | `apps/api/src/content/content.dto.ts:18`                                        | page 1–100000, limit 1–50, optional level and trimmed search max100; unknown status rejected                                                   |
| Persistence         | `apps/api/src/content/content.repository.ts:67`                                 | PUBLISHED with publishedAt <= now; optional level/title-or-description literal search; count/page transaction; displayOrder/title/id ASC       |
| Response projection | `apps/api/src/content/content.service.ts:61`                                    | `level` metadata from persisted Topic.cefrLevel; no backend A1 default; public fields only                                                     |
| Teacher writes      | `apps/api/src/assignments/assignment.controller.ts:54`                          | AuthEnabledGuard → AccessTokenGuard → TeacherGuard → AuthOriginGuard; POST/PATCH service validation                                            |
| Identity            | `apps/api/src/auth/auth.service.ts:95`, `auth.repository.ts` identity predicate | Signed token subject resolves ACTIVE DB user; token role claim is not trusted                                                                  |
| Role/origin         | `apps/api/src/classrooms/teacher.guard.ts:11`, `auth/auth.guards.ts:34`         | TEACHER only; mutations require configured trusted Origin and reject cross-site Fetch Metadata                                                 |
| Ownership/targets   | `apps/api/src/assignments/assignment.repository.ts:74`                          | Owner ID scoped management; active owned classes; active students with active membership in an active owned class; invalid/foreign targets 404 |
| Assignment CEFR     | `apps/api/src/assignments/assignment.service.ts:41`                             | Existing Topic required; submitted targetCefrLevel must equal Topic.cefrLevel; create/edit/publish validate current settings                   |
| Publication         | same service `:56`, `admin/publication.service.ts:147`                          | Assignment publish requires recipients, current published/nonfuture Topic and PublicationService quality/media checks                          |
| Learning readiness  | `apps/api/src/learning/learning.engine.ts:162`                                  | Start additionally requires published entries/senses, five distinct usable items, safe opaque/nonrevealing media and existing snapshot rules   |

Topics are shared editorial content, not teacher-owned class/assignment ledgers.
There is no course/tenant selector or tenant field in this catalogue path. Class
ownership and membership belong to assignment target validation. Do not invent a
tenant parameter or widen AdminGuard to solve this picker.

Topic.cefrLevel (`prisma/schema.prisma:333`) and VocabularySense.cefrLevel (`:374`)
are required enums, not nullable or multivalued. An entry may have senses at
different levels. PublicationService rejects a linked sense whose level differs
from its Topic (`publication.service.ts:199`). It does not derive a majority level.
Null/multiple submitted assignment levels are invalid; no artificial ambiguous
CEFR result was introduced for a database state the schema cannot represent.

## 3. Incident findings and HTTP evidence

| Finding                                     | Evidence before changing runtime code                                                                                                                                                                                                         | Disposition                                                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Implicit A1 filter hides other levels       | `apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx:58` initializes A1; `:86` calls api.topics(targetCefrLevel,1,50). Real B1-only fixture: unfiltered GET200 with B1; same request with level=A1 returns200 with data=[] | Confirmed source/integration mismatch; Gemini must remove implicit filter or expose deliberate level selection                                               |
| Empty/error rendered as loading             | Same dialog `:339–340`: option depends only on topics.length===0; never tests loading/error there. load catch leaves topics empty. `loadingDependencies` initializes false and only gets set false in finally                                 | Confirmed UI defect from source. Backend empty200 is terminal, not an in-progress response. Browser reproduction on user's running server remains unverified |
| CEFR shown without a selection              | Same dialog `:357–359` always shows targetCefrLevel and “Theo chủ đề đã chọn”; initial selectedTopicId is empty                                                                                                                               | Confirmed source defect; server does not choose A1; Gemini owns UI state                                                                                     |
| Only first page loaded                      | Same dialog `:86`, API client `apps/web/src/lib/api-client.ts:344` exposes paging but call always page1                                                                                                                                       | Backend101-topic regression returns50/50/1 with totalPages3, stable IDs/no duplicates; frontend must page/search                                             |
| Wrong route/limit allegation                | Actual caller uses public `/topics` with limit50; not `/admin/topics` or limit100                                                                                                                                                             | Not the proven incident cause. Explicitly tested Teacher admin list403 and invalid public limit100→400 VALIDATION_ERROR                                      |
| Missing/forbidden topic endpoint allegation | Existing public route returns200 to Teacher/Admin/Student/anonymous                                                                                                                                                                           | Not reproduced; no parallel Teacher catalogue or widened Admin endpoint needed                                                                               |
| Empty database/server outage allegation     | Isolated fresh schema deliberately starts empty and returns200/data[]/total0; B1 fixture then returns200                                                                                                                                      | Does not establish contents/health of the user's shared running service. No dev-data seed or publication performed                                           |

AuthSession is stored with useState in `apps/web/src/components/auth-provider.tsx:29`;
its identity is stable. The picker effect does rerun on selectedTopicId/target level,
but an infinite session-identity loop is **not** established. Promise.all combines
topics with protected classroom loading: a classroom/auth failure can also prevent
setTopics. No specific401/403/500/timeout from the user's browser was captured;
these are possible branches to display correctly, not claimed runtime root causes.

Fresh persisted scenario: POST auth/login200 → GET topics200 with a B1 Topic →
POST teacher/assignments201 with the chosen id/level, an owned active class and
active class member → GET assignment200 equals creation response → direct Prisma
read matches topicId/targetCefrLevel → publish200. A1 tampering on create and patch
returns400; null/invalid enum/unknown owner or status fields400; missing Topic404.
Credentials, login bodies, tokens and cookies were never printed.

## 4. Policy preserved, including readiness limitations

- Draft create/edit allows **any existing Topic status**, including DRAFT when its
  ID is known, and exact matching CEFR. This is documented pre-existing policy.
  Public catalogue intentionally exposes only effective PUBLISHED topics. It is
  not an editorial search API for draft IDs.
- Catalogue publication flags do not certify current quality. An administrator
  can change media after publication; assignment publish revalidates quality.
  Tests insert metadata-only published fixtures solely to exercise pagination;
  these do not assert assignable publication or activity readiness.
- An existing real editorial publish operation can pass while activity generation
  fails. New DB test uses the existing nonopaque fixture media: topic publication
  passes, catalogue lists it, assignment publication passes, learner start422 and
  creates zero sessions. This policy difference is reported rather than silently
  changing assignment publishing to learningReady. Opaque fixture media and the
  existing assignment suite exercise successful starts and all five activities.
- Mixed linked-sense CEFR is rejected at assignment publish400. A draft remains
  private. No student access is granted by creating it or by catalogue visibility.
- Existing active Teacher/Student guards, trusted Origin, ownership, target limits,
  maxRuns1–5, passPercent0–100, future UTC deadline, audit atomicity, retries and
  five fixed activities remain unchanged. No client identity/status/score bypass.

## 5. Exact handoff to Gemini 07I-B

Use **GET `/api/v1/topics?page=1&limit=50`**, optional `level` and `search`. Omit
level to fetch all levels. No `status` or empty/null level. No authentication
required for this catalogue. Protected classroom/assignment calls use existing
session.authenticated Bearer flow; refresh cookie is for auth refresh, not a
replacement for the assignment Bearer header. Never call `/admin/topics` here.

Illustrative response (IDs are placeholders, not actual fixture/user records):

```json
{
  "success": true,
  "message": "Topics retrieved",
  "data": [
    {
      "id": "topic-id",
      "slug": "everyday-routines",
      "title": "Everyday routines",
      "description": "Practice familiar routines.",
      "level": {
        "code": "B1",
        "label": "B1",
        "sortOrder": 3,
        "description": "Express experiences and everyday opinions."
      },
      "publishedAt": "2026-01-01T00:00:00.000Z",
      "cover": null
    }
  ],
  "meta": { "page": 1, "limit": 50, "total": 1, "totalPages": 1 }
}
```

Selected Topic `level.code` supplies assignment `targetCefrLevel`; do not read a
nonexistent top-level `cefrLevel` from this catalogue DTO. Assignment views instead
use `topic.cefrLevel`. Title is `title`, not `label`/`name`. No status/readiness
field is returned, so do not infer learningReady from this response.

POST `/api/v1/teacher/assignments` body remains the existing CreateAssignmentDto:
title, topicId, targetCefrLevel required; optional instructions, dueAt, maxRuns,
passPercent, classroomIds, studentIds. GET by returned id rehydrates exact targets.
See [ASSIGNMENTS_API.md](./ASSIGNMENTS_API.md) for full field validation/response.

Recommended UI: unset topic/CEFR until a real selection; explicit loading,
successful-empty/no-match, error/retry and success states. Do not keep “Đang tải…”
after settled requests. Follow meta.totalPages or provide server paging/search;
keep selected topic metadata when it is outside the current page. Recompute CEFR
only on valid selection and clear it if that selection is removed. Fetch classroom
and roster pages using their own contracts, distinguish their failures from topic
failures, cancel obsolete responses and avoid selection-triggered reloads that
overwrite the form. Submit only when topic/CEFR and required form data are valid.

400 VALIDATION_ERROR means query/DTO validation (limit100, unknown status, invalid
enum); 400 BAD_REQUEST means business mismatch/unpublishable content. Protected
routes return401 for missing/inactive/deleted identity,403 for wrong role/origin,
404 for missing/foreign resources,409 for lifecycle conflicts. Public persistence
failure remains sanitized500, never fabricated empty200. Successful empty page:
`data:[],meta:{page:1,limit:50,total:0,totalPages:0}`. Show no matching published
topics, not “database empty” or perpetual loading. No API contract changed.

## 6. Executed verification and environment caveat

All commands below ran against this working tree, from apps/api unless noted.
Existing unit and HTTP suites use doubles where indicated; they are not real DB
E2E. The DB suite uses real Nest HTTP, guards, services, Prisma and local MariaDB.

| Command                                               | Exit/result                                                                                                | Evidence                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| pnpm test                                             | 0;470 tests,36 suites                                                                                      | UNIT_MOCK                                                       |
| pnpm test:e2e, isolated process settings              | 0;861 tests,22 suites                                                                                      | HTTP_INTEGRATION with offline persistence/service doubles       |
| pnpm db:status:learning-test, before writes           | 0; exact schema/version,12 migration checksums, all application tables empty                               | DB_REAL_LOCAL                                                   |
| pnpm db:test:learning-test, isolated process settings | 0;113 tests,23 suites,0 skipped; cleanup/history postflight PASS                                           | DB_REAL_LOCAL; includes3 new07I-A cases                         |
| pnpm lint                                             | 0                                                                                                          | API lint                                                        |
| pnpm typecheck                                        | 0                                                                                                          | API TypeScript                                                  |
| pnpm exec tsc --project tsconfig.db.json --noEmit     | 0                                                                                                          | DB harness TypeScript                                           |
| pnpm build                                            | 0                                                                                                          | Prisma generation + Nest compilation                            |
| pnpm prisma:validate; pnpm prisma:check-migration     | 0 each                                                                                                     | Valid schema; twelve reviewed migrations and expression CHECKs  |
| Scoped Prettier and git diff --check                  | 0                                                                                                          | Changed API files and new report/whitespace                     |
| Root pnpm format:check                                | 2;40 style warnings plus syntax error in existing untracked web/test/stage7-final-real-browser-e2e.cjs:894 | Open frontend formatting/syntax gate; outside this task's files |

The first unisolated HTTP run failed797/856 tests at application setup due to the
local media configuration; first DB run passed96/113 and failed17 existing
media/enrichment tests. All3 new DB cases passed even in that run. These failed
attempts are not hidden or counted as green. Repeating with the established test
process settings below passed the full suites; private .env was not edited.
The five final HTTP cases added afterward verify inactive/deleted Teacher and
missing title/topicId/targetCefrLevel. No production configuration defect is inferred
solely from an offline test importing local environment settings.

The report formatting check explicitly bypasses the repository's `docs/` ignore;
no full-repository formatter was run with write enabled. The existing web browser
script syntax error was observed by Prettier, not repaired or executed here. It is
separate from the Teacher picker incident and remains with the frontend owner.

```powershell
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
pnpm test:e2e
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_05fa22bb0011'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

Exact verified target: `127.0.0.1:3306/vocastep_learning_engine_test_05fa22bb0011`,
MariaDB10.4.32. Only one DB writer at a time. Existing harness rejects wrong target,
history/checksum mismatches or unowned nonempty tables before fixtures. Synthetic
records are registered by exact owned IDs before direct insertion; API-created
assignment/class/topic IDs are registered by the existing fixture. Cleanup removes
only those records and owned login sessions/audit. Final full-run postflight proves
all application tables empty and migration history/checksums intact. No schema
create/reset/drop/migration/seed was needed. No paid provider, R2 or external media
request was used. Media fixtures are metadata only, not real audio acceptance.

Coverage: new tests cover actual Teacher login/select/create/reread, B1 without A1
fallback, all seven enum levels, public role semantics, Admin boundary, inactive
Teacher, null/invalid/tampered CEFR/owner/status, 0/50/51/101 pages, stable tied order,
no duplicate IDs, last-page and literal wildcard search, bad limit100/query, excluded
draft/archived/future/undated topics, mixed-level publish rejection and editorial vs
learning readiness. Existing freshly rerun assignment/classroom/auth suites cover
foreign owners/classes/students, archived/inactive recipients, forged token roles,
deleted identity, deadline/attempt/score validation, atomic audit, grant revocation,
successful learning and all five activity types.

## 7. Remaining boundary and verdict

**BACKEND_FIX_VERDICT = CONDITIONAL.** Backend contract acceptance has real local
proof; runtime backend changes were unnecessary. Tests and the missing integration
clarification are implemented, rather than an unnecessary duplicate endpoint or
policy change. The visible incident cannot be marked closed until Gemini fixes
the documented UI defects and verifies loading/empty/error/selection/search/paging
and assignment submission through a real browser. No current07I-B result was
available to validate here. The actual user's running-server network failure/data
contents, production deployment and Oracle MySQL runtime remain unverified.
No claim of a green frontend/root pipeline follows from these API checks.

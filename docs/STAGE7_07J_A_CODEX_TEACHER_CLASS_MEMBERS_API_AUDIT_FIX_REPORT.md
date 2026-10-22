# Stage 7 — 07J-A Classroom members / join-code audit and regression verification

Date: 2026-10-22. **BACKEND_NO_CHANGE_REQUIRED** for the reported request loop.
**ROOT_CAUSE_FRONTEND** is established by the current source dependency chain;
confirmation of browser request counts after the frontend fix belongs to Gemini
07J-B. **BACKEND_VERDICT = CONDITIONAL** for closing this incident: backend
behavior is verified locally, but browser acceptance is not closed here.

## 1. Git snapshot, ownership and scope

Repository `E:\Project\VocaStep`, branch `main`, HEAD
`56e57929110489062a3160dbd8bef1f3f6e9788d`. Inspected root/nested AGENTS,
README, UI/resource rules, API scripts, CLASSROOM_API, current schema, Stage7
07E/07I-A evidence, controller/DTO/guards/service/repository and test safety gates.
Historical report results were not substituted for fresh execution.

Initial dirty work was preserved:

- API: `api-exception.filter.ts`, `import.engine.spec.ts`, `import.engine.ts`,
  `import.repository.ts`, `assignment.e2e-spec.ts`, `content-import.db-spec.ts`,
  `content.e2e-spec.ts`, `contract-fixture.ts`, `contract.e2e-spec.ts`, `run-db.ts`.
- Web: `next.config.ts`, `admin-studio.tsx`, `batches/batch-detail.tsx`,
  `review-queue/review-queue.tsx`, `admin-api.ts`, `admin-types.ts`,
  `batch-workflows-core.spec.ts`, `enrichment-core.spec.ts`.
- Docs: `ASSIGNMENTS_API.md`; untracked 07A/B/C/D/E/F/07I-A reports, untracked
  API `assignment-topic-picker.db-spec.ts`, and web `stage7-final-real-browser-e2e.cjs`.

A new foreign report `STAGE7_07H_GEMINI_REAL_BROWSER_FINAL_GATE_REPORT.md` appeared
during this task (filesystem creation time23:07:17 local). It reports the same
test schema. It was preserved and is not07J-B browser evidence.

07J-A changes only: new API test `test/classroom-code-roster.db-spec.ts`, its
registration appended to `test/run-db.ts` without removing the prior07I import,
additional cases in `test/classroom.e2e-spec.ts`, and this report. No production
code/API contract change, frontend edit, package/schema/migration/config change,
seed, commit, push or deploy. Shared dev endpoints were not used for mutations.

## 2. Exact route, DTO and response contract

Base `/api/v1`; direct Nest and the existing Next `/api/v1/:path*` rewrite use the
same route suffixes. `apps/web/next.config.ts:32` proxies to the configured API
origin/base path; it does not redirect members to itself or to rotate/disable.
`apps/web/src/lib/api-client.ts:482–517` makes explicit POST actions and GET roster
calls. The actual configured browser base URL/network path was not inspected in
this backend task, so a deployed rewrite topology is not claimed verified.

| Method/path after base                            | Input                                                                                | Success envelope data / behavior                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| GET `/classrooms`                                 | page/limit; optional ACTIVE or ARCHIVED status                                       | 200 teacher class array +meta; owned classes only; active membership counts                                          |
| GET `/classrooms/:classroomId`                    | bounded ID; no query fields                                                          | 200 teacher class view, including code enabled/expiry/rotation metadata and _count.memberships; never plaintext/hash |
| GET `/classrooms/:classroomId/members`            | page default1,1–100000; limit default20,1–50, integers; no status/search/role fields | 200 active membership array +meta, owner scoped; joinedAt DESC,id DESC                                               |
| POST `/classrooms/:classroomId/join-code/rotate`  | omitted body or `{}`                                                                 | 200 `{classroomId,code,expiresAt}`; newly generated plaintext only in this response; ACTIVE class required           |
| POST `/classrooms/:classroomId/join-code/disable` | omitted body or `{}`                                                                 | 200 teacher class view; persisted enabled=false, hash=null, expiry=null; rotatedAt retained                          |
| POST `/classrooms/:classroomId/archive`           | omitted body or `{}`                                                                 | 200 archived teacher class view; disables/clears code and retains enrollments                                        |
| POST `/classrooms/:classroomId/unarchive`         | omitted body or `{}`                                                                 | 200 active view; does not restore old code                                                                           |
| POST `/student/classrooms/join`                   | `{code}` only, body not URL                                                          | 200 own membership with student-safe class view; current code required;10 attempts/IP/minute/process                 |

All listed Teacher operations require an active authenticated **TEACHER** who owns
the class. ADMIN and STUDENT have no roster/management bypass. Token role claims
do not supply authority: AuthService resolves the current active DB identity.
Writes require trusted Origin and reject cross-site Fetch Metadata. Classroom IDs
are1–30 ASCII letters/digits/underscore/hyphen. Extra body/query fields are rejected.

Response headers include `Cache-Control: no-store`, `X-Request-ID`, JSON content
type; no Location header or redirect. Most actions/roster/detail use message
`Request completed successfully`. A valid empty roster is exactly:

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

Nonempty items have `id,classroomId,studentId,status,joinedAt,removedAt` and
`student:{id,displayName}`. No email, code, hash, authentication material or student
progress is selected. Count and list use the same ACTIVE membership predicate and
RepeatableRead snapshot. ACTIVE membership count does not mean attendance or
learning progress, and does not add a separate student-user-status filter.

Teacher class data fields are `id,teacherId,name,description,targetCefrLevel,status,
archivedAt,createdAt,updatedAt,joinCodeEnabled,joinCodeExpiresAt,joinCodeRotatedAt,
_count:{memberships}`. Rotate data is a different DTO, not a class or roster view;
it has no `_count`, `updatedAt` or membership list. No client needs a response-shape
change or repeated roster polling to reconcile these actions.

| Status/code                    | Meaning verified from source/tests                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 400 VALIDATION_ERROR           | malformed/unknown body/query, including limit100/51, page0/fractional, extra role/status, invalid IDs/code format |
| 401 UNAUTHORIZED               | missing/invalid/expired bearer or inactive/deleted DB identity                                                    |
| 403 FORBIDDEN                  | wrong role, untrusted Origin or cross-site mutation                                                               |
| 404 NOT_FOUND                  | missing/foreign class; well-formed old/disabled/expired/archived/ineligible code                                  |
| 409 CONFLICT                   | rotation on archived class; removed student rejoin; bounded contention exhausted                                  |
| 429 TOO_MANY_REQUESTS          | student join attempt limit; never a reason to remove rate controls                                                |
| 500 INTERNAL_SERVER_ERROR /503 | sanitized internal/configuration failures, not successful empty results                                           |

Full pre-existing contract: [CLASSROOM_API.md](./CLASSROOM_API.md). No contract
change was necessary.

## 3. Source trace and backend negative findings

| Path               | Evidence                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controller guards  | `apps/api/src/classrooms/classroom.controller.ts:58` uses AuthEnabledGuard,AccessTokenGuard,TeacherGuard,AuthOriginGuard                          |
| Members GET        | controller `:94`; ClassroomService.roster `classroom.service.ts:46`; repository.roster `classroom.repository.ts:155`                              |
| Detail GET         | service `:43` → transaction-owned lookup `classroom.repository.ts:44`; no mutation/audit call                                                     |
| Read persistence   | repository roster uses only owner findFirst, membership count/findMany in RepeatableRead; stable joinedAt/id order                                |
| DTO/pagination     | `classroom.dto.ts:69–100`, `content/content.dto.ts:18–32`; global whitelist/forbidUnknown validation in configure-app.ts                          |
| Rotate             | `classroom.service.ts:81–97`: owned active lookup, randomBytes16, SHA-256 digest, seven-day expiry, update+audit in same Serializable transaction |
| Disable            | service `:99–110`: owner lookup, clear hash/expiry and disable, update+audit atomically; no membership update                                     |
| Code eligibility   | repository `:83–96`: digest match, enabled, ACTIVE class, unexpired, active Teacher owner                                                         |
| Concurrency bounds | repository `:117–134`: Serializable, retries only P2002/P2034, maximum3 executions then409                                                        |
| Response pipeline  | common/http/success.interceptor.ts only maps values/envelopes; request-id middleware and auth identity path do not write classroom state          |
| Prisma client      | prisma/prisma.service.ts lazy plain client, no mutation hook on reads or query logging                                                            |

No GET route calls rotate, disable, refresh, audit, enrollment writes, scheduler,
event publication or updatedAt writes. ClassroomModule registers REST controllers,
Prisma/auth/services and join throttling; no SSE/websocket/event emitter/cache
invalidation channel exists on this path. HTTP responses do not execute another
HTTP call or tell a browser to follow a members redirect. This is CODE_ONLY path
evidence plus the DB snapshot/HTTP evidence below, not merely a search-result claim.

Snapshot tests compare full persisted class row (including private join state and
updatedAt), all owned memberships and exact audit rows before/after repeated GETs.
Only boolean comparisons are emitted, so an assertion cannot dump hashes.
Read-only behavior holds with no students, one student,21 students, active code,
disabled code, expired code and archived class. An expired enabled code remains
expired during reads: there is no implicit renewal or reactivation.

## 4. Root cause and precise Gemini handoff

The source explains why the loop starts after rotate/disable even with count0:

1. `join-code-panel.tsx:81` calls onClassroomUpdate with a new object after rotate;
   `:109` supplies the disable response object. Parent `teacher-classroom-detail-page.tsx:295`
   stores it in localClassroom. No roster membership mutation is involved.
2. Parent `:302–311` passes an inline onMemberCountChange callback. With non-null
   localClassroom, it **always creates a new object**, even if the count is still0.
   Before localClassroom is populated, its null-return branch can bail out; this
   accounts for the action being the apparent trigger.
3. `roster-panel.tsx:73–89` invokes this callback after each successful roster GET
   and includes the callback identity in load's useCallback dependencies.
4. Updating the parent makes a new callback identity, therefore a new load identity.
   `lib/use-resource.ts:15–28` reruns its effect when load changes, starting another
   GET. Its stale-response guard does not prevent the callback side effect inside
   load. The unchanged resource key/page/count does not stop this cycle.

This is **ROOT_CAUSE_FRONTEND / CODE_ONLY** causal evidence. It is not a measured
browser timeline. Initiator=requests.js and HTTP200 alone are not used as proof.
There is no server-side event loop to suppress and no rationale to change page
size, rate controls, auth, response fields or GET behavior.

Gemini should stabilize the member-count callback, return the previous state when
count is unchanged, and avoid state feedback inside a request loader causing its
own dependencies to change. Preserve classId/page/explicit refresh dependencies,
stale response protection and legitimate refresh after member removal. Join-code
metadata updates do not require endless member refetching. Keep action buttons
mutually disabled/serialize code commands while a request is pending. Do not
automatically replay a rotation to recover a lost plaintext response.

07J-B browser acceptance must measure initial GETs and GETs after rotate/disable
until settled, with a finite idle observation,0 and nonempty rosters, pagination,
errors and rapid action handling. Redact the displayed code from screenshots,
console/HAR/traces and reports. No live real-code mutation was authorized or done
by this task. No07J-B report was present when checked; this browser gate stays open.

## 5. Integrity, replay and race semantics

- Creation starts disabled; rotation generates a fresh128-bit random code and
  stores only its unique SHA-256 digest. Plaintext is returned only by rotation,
  retained only as a test-local variable here, never printed or copied from the
  user's screenshot. The DB snapshot and audit never contain plaintext.
- A second rotate/retry is a **new command**, not an idempotent recovery receipt.
  Previously returned code becomes invalid. There is no Idempotency-Key contract.
  A timeout after commit cannot recover the old plaintext through GET. A deliberate
  fresh rotation is the supported recovery; UI must show the latest result.
- Disable is state-idempotent: repeated calls stay disabled, but each successful
  command writes an audit and can update updatedAt. joinCodeRotatedAt remains
  historical metadata, not evidence the code is still active.
- Concurrent rotations may both commit or return bounded409. At rest exactly one
  of the committed response codes matches the current digest. There is no claim
  every successful response remains current after a later rotation.
- Rotate racing disable follows **transaction serialization order**, not click or
  HTTP response arrival order. A rotate that commits last intentionally enables
  a new code. A final acknowledged disable with no later rotate remains disabled
  through repeated reloads. Client serialization avoids displaying stale results;
  imposing unconditional disable-wins would be an unrequested contract change.
- Old/expired/disabled code join404 creates no enrollment. Duplicate valid joins
  keep one membership. Rotate/disable do not touch membership IDs, status, joinedAt
  or removal history, and do not change active member counts. Archive retains
  membership history. Existing suite covers removal and unarchive revocation.
- Ownership and audit are inside the same transaction. New rollback regression
  changes join state in a real transaction and forces an invalid-actor audit FK
  failure, proving no join state/audit change survives. Existing transaction unit
  tests cover bounded retries and nonretryable failures.

## 6. Safe database procedure and executed verification

Exact reserved target: **127.0.0.1:3306/vocastep_learning_engine_test_05fa22bb0011**,
actual **10.4.32-MariaDB**. Existing harness verifies exact server identity/schema,
all12 migration names/checksums/completion and empty application tables before
fixtures. Its local credential source is read privately and schema is replaced in
memory only. No migrate/seed/reset/drop
or creation of another schema was needed. The shared dev database was not queried.

A possible browser-writer PID was observed initially and had terminated on direct
PID recheck; no matching writer remained before preflight. Our DB writers ran
serially and no Gemini/browser suite was started by Codex. These process checks
are not an exclusive schema lock. The subsequently appearing07H report names the
same schema, so external writer overlap during the first failed run cannot be
excluded or proven from this evidence. It must not be claimed that cross-team
serialization was guaranteed. Later diagnostic and final manifest runs passed
all116 tests and cleanup; the initial unexplained failures remain disclosed.
Fixtures use owned Teacher/other Teacher/Student/class/member IDs; additional IDs
are registered before direct insertion. Existing finally cleanup removes only
those owned records, including audits and sessions. Full-run postflight verifies
all application tables empty and migration history/checksums intact.

Security observation: while inspecting the new07H report, one line containing an
embedded database connection URL with credentials was accidentally forwarded to
tool output. The value is not repeated here or in the final response. The affected
foreign report remains under Gemini ownership; its author must redact the embedded
credential before committing/sharing it. This report and the07J tests contain no
credential values, join-code plaintext/hash values, cookies or signed URLs. No
claim that every inspection output was free of sensitive information is made.

Process settings for offline API/DB execution:

```powershell
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_05fa22bb0011'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

| Actual command/check                              | Exit/result                                              | Evidence level                                                                      |
| ------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| pnpm db:status:learning-test                      | 0; exact identity,12 checksums, application tables empty | DB_REAL_LOCAL read-only preflight                                                   |
| pnpm test                                         | 0;470 tests/36 suites                                    | UNIT_MOCK, including current crypto/retry/policy tests                              |
| pnpm test:e2e                                     | 0;868 tests/22 suites                                    | HTTP_INTEGRATION, offline repositories/services where existing fixtures use doubles |
| pnpm db:test:learning-test final                  | 0;116 tests/24 suites;0 skipped, postflight PASS         | DB_REAL_LOCAL, actual Nest HTTP/auth/Prisma/MariaDB                                 |
| pnpm lint                                         | 0                                                        | API source/tests lint                                                               |
| pnpm typecheck                                    | 0                                                        | API TypeScript                                                                      |
| pnpm exec tsc --project tsconfig.db.json --noEmit | 0                                                        | Includes new DB harness/tests                                                       |
| pnpm build                                        | 0                                                        | Prisma generation + Nest compilation                                                |
| Scoped Prettier; git diff --check                 | 0                                                        | Changed API files and this report only                                              |

New HTTP cases prove finite repeated empty GET schema/meta/no-store/no-redirect,
validation before persistence, Origin/Fetch Metadata protection for both actions,
and real500 error envelope with a failing repository double instead of false200.
These are not real DB evidence. New DB cases cover deliberate repeated reads with
full snapshots,0/1/20/21 membership pagination/stable ties/no duplicates, actual
persisted code lifecycle and expiry, old-code rejection, replay/races, role/foreign
ownership, invalid queries/bodies, archive handling and audit rollback. Existing
fresh suites additionally cover inactive/deleted identity, token role forgery,
join throttling, enrollment uniqueness/removal, expired/archived codes, assignments
and all five learning activities.

First full DB run:104/116 passed,12 failed across existing import/enrichment/07I
tests; all3 new07J cases passed and final cleanup gate succeeded. It was not
reported as green. A guarded diagnostic rerun using the same real fixture runner
passed116/116,24 suites, postflight PASS; no assertion diagnostics fired, so the
initial failures' root cause remains unproven. The temporary diagnostic wrapper
was outside the repo and restricted output to numeric/boolean assertions and
source locations. Two failed diagnostic setup attempts performed no DB writes
(Windows preload path/duplicate ts-node registration); neither is test evidence.
The final manifest-command rerun passed116/116 with cleanup/checksums PASS in
53.602 seconds. It includes the additional expired-code read and audit-rollback
assertions and is the final DB evidence. Two complete reruns passed; the initial
unreproduced failure is retained as a suite-reliability limitation, not attributed
to the classroom API without evidence.

No backend failing reproduction of the request loop existed before these tests,
so there is no invented red-to-green production patch claim. The change is
regression coverage and evidence, consistent with BACKEND_NO_CHANGE_REQUIRED.

## 7. Acceptance audit and remaining boundaries

The backend supplies a stable read-only roster, persists code actions atomically,
retains enrollments, enforces ownership and does not emit a loop/refetch event.
No server workaround was introduced for the React dependency cycle.

**BACKEND_VERDICT = CONDITIONAL** for incident closure. Backend contract tests
are separated from **BROWSER_REAL: not executed / pending07J-B**. The frontend
root-cause chain needs a Gemini fix and actual browser request-count proof before
claiming the user-visible issue closed. Production configuration, the user's
running network timeline, Oracle MySQL and a frontend/root build are outside the
verified scope. No external provider/storage or real student data was used.

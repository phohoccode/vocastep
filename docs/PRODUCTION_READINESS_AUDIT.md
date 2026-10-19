# Production readiness and security audit — Prompt 32A

Timestamp: 2026-10-20, Asia/Saigon. Repository: `E:\Project\VocaStep`.
Baseline: branch `main...origin/main`, commit `49f88e1`, clean tracked/untracked
worktree and empty staged diff. Historical delivery notes were checked against
source; they are not current execution evidence.

**Decision: NOT READY.** Backend regression and isolated MariaDB checks pass,
but root validation fails, the production database engine and deployment topology
are unverified, and a recovery/rollout drill is missing. This audit does not
authorize deployment. A passing local build/health check is not release approval.

## Scope and observed baseline

Reviewed AGENTS, README, implementation plan, ADRs 0001–0003, stack, architecture,
backend/database/API/security/testing docs, the actual API contracts for auth,
Learning, Admin, Classroom, Assignments, Attendance and Reports, media storage,
local DB/E2E workflows and recent verification reports. Frontend source was not
changed. Runtime observed: Node 22.13.1, pnpm 10.34.5, Prisma 7.10.1.

| Area / prior prompt | Actual source and state                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation/Auth     | AppModule, common HTTP pipeline, config, Prisma, AuthModule and five auth routes present                                                                            |
| Content/Admin/media | ContentModule, AdminModule, PublicationService, MediaModule, S3 adapter, upload-intent/finalize/cancel/preview and approved gateway present                         |
| Learning/learner    | LearningModule with five ordered activities, owned persisted attempts/answers, first-response scoring; LearnerModule read aggregations present                      |
| 26A Classroom       | `src/classrooms/`, Classroom and ClassroomMembership, owner guards and join-code lifecycle present                                                                  |
| 28A Assignments     | `src/assignments/`, Assignment and two target tables, linked LearningSession.assignmentId present                                                                   |
| 29A Attendance      | `src/attendance/`, AttendanceSession/Record, manual statuses, live roster and final close present                                                                   |
| 30 starter import   | No starter-v1 importer/package/command found in source/scripts/docs inventory; not recreated. Existing seed-content is illustrative DRAFT local seed, not Prompt 30 |
| 31A Reports         | `src/reports/`, seven documented GET routes, typed Swagger and native DB tests present                                                                              |
| CI                  | `.github/workflows/ci.yml`: pinned Node file, pnpm setup, frozen-lockfile install, `pnpm validate`; no deployment or DB/browser/cloud verification job              |

Nine migrations are ordered auth foundation → refresh family → content → editorial
review → learning → media storage → classroom → assignments → attendance. Reviewed
consistency checks and actual isolated metadata/constraints passed. No schema or
migration was generated, changed or applied during this audit. Existing refresh
family backfill and additive later migrations are historical artifacts, not grounds
to rewrite or replay them on a populated shared database.

## Findings ranked by priority

No Critical vulnerability was established within the inspected/tested scope.
This is not a penetration-test or dependency-vulnerability certification.

| ID / severity                                              | Evidence and impact                                                                                                                                                                              | Action / status                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1 High — CLI bypass of target verification                | Baseline prisma.config allowed any supplied DATABASE_URL for DB-backed commands, without the verified runner's target/precondition checks; prisma-status inherited and printed raw CLI output    | **FIXED.** Config uses `prismaCommandPolicy`: only existing guarded local deploy/status paths with exact host/port/schema preflight are accepted. Missing/remote/unknown/production targets and destructive CLI forms refused. Offline commands use a credential-free placeholder. Status delegates to sanitized disposable DB runner. 22 unit and 4 actual CLI regression tests PASS |
| H2 High release gate — workspace validation fails          | Both current `pnpm validate` executions exit 1 at format check with 47 unchanged frontend paths; later root stages never execute                                                                 | **OPEN**, Gemini handoff below. No frontend edits or weakened format gate                                                                                                                                                                                                                                                                                                             |
| H3 High release gate — production engine not verified      | Actual DB evidence is MariaDB 10.4.32; Compose specifies mysql:8.4.7 but no disposable 8.4 instance was tested                                                                                   | **OPEN**, Oracle MySQL 8.4 NOT VERIFIED. Verify all nine migrations, CHECK/FK/index/JSON behavior and full native regression on a separately approved disposable 8.4 target                                                                                                                                                                                                           |
| H4 High operational — recovery/rollout unproven            | TESTING_DEPLOYMENT specifies backups/restores generally, but no concrete approved production backup identity, restore drill, RPO/RTO or rollout runner is established                            | **OPEN**, operator must supply/verify recovery evidence and least-privilege migration procedure before release; local CLI now intentionally refuses production                                                                                                                                                                                                                        |
| M1 Medium — liveness is not readiness                      | HealthController only returns process status; built production probe returns health 200 without DB/storage/auth and `/api/v1/health/ready` 404                                                   | **OPEN**, do not use health alone as a traffic-readiness gate. Add separately scoped bounded DB/schema/storage/auth checks or equivalent external pre-traffic checks                                                                                                                                                                                                                  |
| M2 Medium — deployment auth/cookie/proxy/rate assumptions  | Auth and join/media throttling use process memory; proxy trust is not configured; cookies are Secure/Lax in production; only exact WEB_ORIGIN is allowed                                         | **OPEN**, confirm same-site HTTPS topology and gateway/shared limits for chosen replica/proxy layout. Do not enable generic trust-proxy or weaken Origin/CORS; deployed browser proof missing                                                                                                                                                                                         |
| M3 Medium — media operational limits need deployment proof | Signature checks are magic-byte checks, not a full decoder/malware scan; public gateway buffers whole objects, no Range/cache; pending sealed/orphan retention needs external operational policy | **OPEN**, limits/timeouts are enforced and cancellation only deletes generated exact keys. Confirm bucket lifecycle, least-privilege IAM, upload/egress/concurrency budget and any required deeper scanning. No broad cleanup was attempted                                                                                                                                           |
| M4 Medium — production configuration not attested          | Private local config presence and development syntax validate; that does not prove production secret entropy, grants, TLS DB transport, AUTH_ENABLED, storage scope or rotation                  | **OPEN**, validate independently supplied release settings privately. Auth disabled fails closed (503), but startup health alone cannot detect unusable auth                                                                                                                                                                                                                          |
| M5 Medium — explicit Swagger override is public            | Production defaults off and returns 404 in tests/probe; SWAGGER_ENABLED=true enables UI/JSON without a documentation-specific guard                                                              | **OPEN deployment condition**, leave off or restrict at the deployment gateway per API_CONVENTIONS; no cloud/proxy setting changed                                                                                                                                                                                                                                                    |
| L1 Low — historical documentation can be misread           | README/general docs contain early module outlines and historical PASS/BLOCKED entries; REAL_LEARNING_E2E has both an early blocked run and a later local fixture PASS                            | **DOCUMENTED**, this dated audit supersedes historical release inference without erasing records. Existing local result metadata says PASS; no fresh cloud/browser claim is made                                                                                                                                                                                                      |

The new CLI marker `VOCASTEP_PRISMA_PREFLIGHT` is set only in child environments
by existing runners after their checks. It contains no credentials. It guards
accidental operations, not hostile code execution or stolen DB credentials; a
caller able to modify the config/marker can bypass it. Database IAM, network
restrictions and release authorization remain essential. Do not set the marker
manually. Guarded local/E2E runner behavior and schema remain unchanged.

## Security checks and boundaries

- Auth: Argon2id hashing, generic failed login, HS256/issuer/audience/expiry/
  tokenUse checks; current ACTIVE DB identity supplies role. Registration only
  creates STUDENT. Opaque refresh values are SHA-256 hashed at rest; rotation,
  replay-family revocation, concurrent reuse, expiry/inactive users and logout
  were exercised with real local Prisma persistence. Logout revokes refresh
  family; existing short-lived access JWT is not claimed revoked immediately.
- Browser boundary: exact credentialed CORS origin, required trusted Origin on
  writes, cross-site Fetch Metadata rejection; host-only HttpOnly/Lax cookie,
  Secure in production. Offline HTTP tests exercise preflight/headers and
  negative origins; this is **not real-browser CORS evidence**.
- Authorization: current role guards protect Admin/Teacher/Student routes;
  teacher classroom/assignment/attendance/report predicates include authenticated
  owner, learner reads/writes use authenticated learner and live grants. Foreign
  records return safe 404; ADMIN has no implicit teacher/learner bypass. Reports
  reject client identity widening and keep self-study explicitly unavailable.
- Learning: actual native tests cover owner/question/batch isolation, activity
  order, no correctness/keys before submission, server first-answer scores,
  repeated/stale answers, retry/resume/frozen totals, racing create/start/submit,
  ownership constraints, rollback and stale-content recovery. No parallel scoring
  implementation was added.
- Attendance: absent, late, present, excused and unmarked remain distinct;
  close does not manufacture absences. Reports use persisted bounded score
  records and current membership; arbitrary IDs do not widen scope.
- Media: Admin-only owner-bound expiring upload intents, ten-active-intent quota,
  random keys, type/extension/MIME/size/hash/signature checks, HEAD/GET verification,
  immutable verified-key sealing, idempotent finalize and cancellation races are
  covered. Private preview is Admin-only signed GET for 60 seconds. Public gateway
  requires APPROVED plus reviewer/time, hides DRAFT/ARCHIVED, and uses no-store/
  nosniff. Manual managed storage pointers cannot be edited through DTOs. Explicit
  editorial approval/publication stays required; no real content was approved.
- Resource bounds: strict whitelist/unknown-field rejection, DTO pagination and
  deterministic ordering, answer batch/response limits, standard JSON parser
  limit, short Serializable/RepeatableRead transactions and bounded contention
  retries. S3 uses two SDK attempts, 3-second connect and 15-second request timeout;
  image/audio ceilings are configured within 10/50 MiB. End-to-end load/streaming
  and proxy timeouts have not been verified.
- Logs: central exception filter hashes diagnostics and emits bounded class/
  call-site/request-ID data, never raw exception text, cookies, SQL or signed
  queries. Validation hides submitted values; test-only contract controllers are
  absent from production AppModule. Audit rows share write transactions and use
  actor/action/target metadata, not secrets or student answers.
- Secret inventory: only tracked env examples found; `.env*` and local E2E
  artifacts are ignored. Narrow tracked-file filename-only scan for private-key,
  AWS access-key and GitHub-token patterns returned no match. This limited scan
  does not prove repository history is secret-free. No secret values were printed.

## Targets and external verification

| Target/check                           | Current evidence / status                                                                                                                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DB used by this audit                  | `127.0.0.1:3306/vocastep_learning_engine_test_29a0b8e74c12`, live identity MariaDB 10.4.32; all nine checksums complete, application tables empty before/after                                                                                               |
| DB writes                              | Only controlled existing native-test fixtures, including transient role/content records; exact fixture cleanup PASS. No persistent administrator, dev product data, broad reset/delete or shared schema write                                                |
| `vocastep_dev`                         | Not queried/migrated/seeded/reset. Existing guarded test resolver privately reads local connection configuration and replaces schema in memory                                                                                                               |
| Oracle MySQL 8.4                       | **NOT VERIFIED / execution NOT RUN**. No confirmed disposable 8.4 target used; port inventory showed 3306, no 3307 listener                                                                                                                                  |
| R2 bucket/endpoint                     | **[REDACTED: configured local bucket/endpoint, environment designation unverified]**. Metadata-only diagnostics report fields present, valid gateway/storage syntax, no R2 public alias and 0 network requests                                               |
| Real R2 write/delete smoke             | **NOT RUN**; bucket not independently designated for this audit's writes. A process/file smoke opt-in and valid syntax are insufficient production-safety proof                                                                                              |
| Admin real upload/private preview      | Provider-mocked unit/HTTP plus real DB/fake-storage lifecycle PASS; **live browser/R2 verification NOT RUN**                                                                                                                                                 |
| Browser CORS/deployed cookies          | **NOT RUN / NOT VERIFIED** in this task. API header tests do not prove browser acceptance or R2 bucket CORS                                                                                                                                                  |
| Live Learning/browser/content approval | **NOT RUN / NOT VERIFIED** for current release. Historical `.local-e2e/20261019-2dd56baab8cf/live-result.json` exists with overallStatus PASS, but not replayed; fixture pipeline evidence does not certify production content or exact-object cloud cleanup |
| Live servers                           | Inventory found web 3000 and DB 3306, no API 3001/3113 listener. Audit started/stopped only its own transient built API probe; existing processes untouched                                                                                                  |

## Commands actually executed

Commands run at repository root unless filtered. Process-only settings for the
native DB tests and offline HTTP suites:

```powershell
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_29a0b8e74c12'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED='vocastep_learning_engine_test_29a0b8e74c12'
```

No `.env` was edited. Offline HTTP tests must not inherit a dev-only HTTP media
gateway while Jest sets NODE_ENV=test (which correctly requires HTTPS); media
is disabled only in the test process. The real configured development media
contract passes metadata diagnostics. No production validation was weakened.

| Command                                                                                                          | Actual outcome                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git status --short --branch`, `git diff --stat`, `git diff --cached --stat`, scoped diffs/inventory             | PASS: clean baseline main; current changes limited to inventory below, index empty                                                                                |
| `node --version`, `pnpm --version`                                                                               | v22.13.1; 10.34.5                                                                                                                                                 |
| `pnpm validate` before and after code fix                                                                        | **FAIL** at format check: same 47 existing frontend files. Prisma validate and nine-migration/schema consistency PASS; later root stages NOT RUN by this pipeline |
| `pnpm prisma:check-migration` after CLI policy change                                                            | PASS, offline nine-migration/expression-CHECK consistency                                                                                                         |
| `pnpm --filter @vocastep/api exec jest --runInBand prisma-command-policy.spec.ts`                                | PASS 22 tests / 1 suite; included again in full unit suite                                                                                                        |
| `pnpm --filter @vocastep/api exec jest --config test/jest-e2e.json --runInBand prisma-operations.e2e-spec.ts`    | PASS 4 tests / 1 suite; actual CLI refusal/status-redaction, no DB; included again in full HTTP suite                                                             |
| `pnpm --filter @vocastep/api test`                                                                               | PASS 284 tests / 26 suites                                                                                                                                        |
| `pnpm --filter @vocastep/api test:e2e` with process media disabled                                               | PASS 537 tests / 17 suites. Offline service/repository/provider doubles except explicit no-network CLI subprocesses                                               |
| `pnpm db:status:learning-test` before/after CLI fix                                                              | PASS exact target identity, all nine complete migrations/checksums and empty application tables                                                                   |
| `pnpm db:test:learning-test`                                                                                     | PASS 42 tests, 10 suites plus standalone cases; real HTTP/auth/Prisma/MariaDB, storage fake; all fixture rows removed and migration history intact                |
| `pnpm --filter @vocastep/api lint`                                                                               | PASS, zero errors/warnings                                                                                                                                        |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json`                                       | PASS, includes tools/native DB test sources                                                                                                                       |
| `pnpm --filter @vocastep/api build`                                                                              | PASS Prisma client generation and Nest production build; no concurrent generation                                                                                 |
| `pnpm --filter @vocastep/web lint`                                                                               | PASS                                                                                                                                                              |
| `pnpm --filter @vocastep/web typecheck`                                                                          | PASS                                                                                                                                                              |
| `pnpm --filter @vocastep/web test`                                                                               | PASS 98 core tests; no browser claim                                                                                                                              |
| `pnpm --filter @vocastep/web build`                                                                              | PASS Next.js production build, route generation and TypeScript; no frontend source change                                                                         |
| Metadata-only `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts` | PASS exit 0; apiValid/mediaValid/smokeValid true, gatewayPathValid true, 0 network requests. No provider permissions/reachability claim                           |
| Inline Node built production startup probe                                                                       | PASS health 200, Swagger UI/JSON 404, disabled-auth Admin 503, absent readiness route 404; no DB/storage configured, transient child stopped                      |
| Targeted `pnpm exec prettier --check README.md apps/api`                                                         | PASS                                                                                                                                                              |

Final documentation and scope checks:

- `pnpm exec prettier --ignore-path NUL --check docs/PRODUCTION_READINESS_AUDIT.md`:
  PASS. The explicit override checks this report because historical docs are ignored
  by the repository formatter; historical documents were not reformatted.
- `git diff --check`: PASS (exit 0). Each of the four new files also has zero
  whitespace diagnostics from `git diff --no-index --check -- NUL <path>`;
  those comparisons return exit 1 because the new file differs from `NUL`.
- Final worktree inventory: nine modified and four new files, no deletions;
  `git diff --cached --stat` is empty. No protected-scope files changed.

`pnpm install --frozen-lockfile` was intentionally NOT RUN: dependencies were
already installed, manifests/lockfile unchanged, generation/build/test executed.
CI specifies frozen install, but no clean install/remote CI run is claimed.
Dependency advisory scan, external penetration test, production traffic/load,
real R2/browser E2E and any migration/seed/import command were NOT RUN.

## Recovery and controlled release handoff

Before changing the readiness decision, the release owner must:

1. Close the workspace formatting gate without touching unrelated product logic;
   rerun the complete root pipeline on a clean candidate and clean frozen install.
2. Establish the actual staging/production engine/version/topology and a disposable
   matching DB. Review the forward SQL and checksum history; run fresh and repeat
   migration deployment plus native regressions there. MariaDB cannot close 8.4.
3. Name backup/restore owners, target identities and retention, choose RPO/RTO,
   protect encrypted backups, and prove a restore into a separate approved target
   with schema checks and row-integrity checks. No production restore is authorized
   here. Do not use reset/rollback SQL as an incident recovery shortcut.
4. Review a least-privilege, target-confirmed release migration runner. The current
   policy intentionally refuses production; do not bypass the guard or reuse
   test confirmations. Use expand/contract changes; after a failure stop traffic
   rollout, assess history/data state and forward-fix or restore through the
   approved recovery plan. Never rewrite an applied migration.
5. Privately attest production auth secret/rotation, DB grants/TLS, private bucket
   IAM, gateway URL, exact CORS origin, cookie same-site topology, external rate
   limiting, ingress body/concurrency/timeouts and Swagger policy. Restrict debug
   and documentation exposure; validate optional services before routing traffic.
6. Obtain authorized non-production bucket and legitimate role sessions through
   safe login, then run real upload/finalize/private-preview/approval-revocation
   and browser CORS/cookie checks, with exact-object cleanup evidence. Verify
   editorial approvals/licences/content independently. Do not ask for tokens in chat.

## Gemini/frontend handoff

No frontend defect was fixed in this backend audit. Root formatting reports 47
existing files, precisely these groups:

```text
apps/web/src/app/(learner)/{assignments,attendance,classrooms}/page.tsx
apps/web/src/app/teacher/{assignments,attendance,reports}/page.tsx
apps/web/src/components/app-navigation.tsx
apps/web/src/features/classrooms/{join-classroom-dialog,student-classroom-detail-page,student-classrooms-page}.tsx
apps/web/src/features/learner/assignments/{learner-assignment-detail-page,learner-assignments-page}.tsx
apps/web/src/features/learner/attendance/student-attendance-page.tsx
apps/web/src/features/teacher/assignments/{create-assignment-dialog,edit-assignment-dialog,teacher-assignment-detail-page,teacher-assignments-page}.tsx
apps/web/src/features/teacher/attendance/{attendance-sessions-panel,close-attendance-dialog,create-attendance-dialog,teacher-attendance-overview-page,teacher-attendance-session-page}.tsx
apps/web/src/features/teacher/{create-classroom-dialog,edit-classroom-dialog,join-code-panel,roster-panel,teacher-classroom-detail-page,teacher-classrooms-page}.tsx
apps/web/src/features/teacher/reports/{assignment-reports-table,attendance-reports-table,learning-reports-table,period-filter,report-summary-cards,student-report-detail-dialog,student-reports-table,teacher-reports-page}.tsx
apps/web/src/lib/{assignment-contracts,attendance-contracts,report-contracts}.ts
apps/web/test/{assignment-core,assignment-journey,attendance-core,attendance-journey,classroom-core,classroom-journey,reports-core,reports-journey}.spec.ts
```

Brace groups above enumerate the exact command-warning paths (47 total), not shell
commands to run. Gemini should format those files and rerun root validation.
The known UI contracts still need live role/browser integration on a confirmed
test environment; 98 passing core tests and previous mocked browser reports do
not establish release-domain CORS, cookies, private preview or content readiness.

## Change inventory and safety

Modified:

- `README.md` — current guarded status behavior and audit link.
- `apps/api/prisma.config.ts` — strict command/target gate and offline datasource.
- `apps/api/scripts/prisma-status.cjs` — sanitized guarded status delegation.
- `apps/api/test/db-tools.ts`, `apps/api/test/learning-db-tools.ts`,
  `apps/api/test/local-e2e.ts` — internal preflight handoff after existing checks.
- `docs/LOCAL_DATABASE.md`, `docs/TESTING_DEPLOYMENT.md` — reconcile operational
  instructions without erasing historical records.
- `docs/IMPLEMENTATION_PLAN.md` — verified summary for this prompt.

New:

- `apps/api/src/config/prisma-command-policy.ts`.
- `apps/api/src/config/prisma-command-policy.spec.ts`.
- `apps/api/test/prisma-operations.e2e-spec.ts`.
- `docs/PRODUCTION_READINESS_AUDIT.md` (this report).

No deletions, frontend/env/dependency/lockfile/schema/migration/cloud/CI changes.
There were no initial user changes to overwrite; later scope/index checks preserve
that baseline. Test-only exact fixture deletion is the established cleanup path,
not a destructive database operation. No production or existing dev account/data
write, real bucket operation, persistent admin, deploy, stage/commit/push or
remote configuration change occurred. No secret values were printed.

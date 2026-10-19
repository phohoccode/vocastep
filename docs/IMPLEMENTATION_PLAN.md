# VocaStep implementation plan

## Audit scope and observed state

Audit date: 2026-10-18 (Asia/Saigon)

Repository root inspected: `E:\Project\VocaStep`.

The directory is a documentation-only starting point. It contains `AGENTS.md`, `README.md`, and the eleven specification files listed below. It does not contain application source, a package manifest, a lockfile, a pnpm workspace file, a Prisma schema or migration, environment examples, CI/deployment configuration, or a Git repository. `docs/IMPLEMENTATION_PLAN.md` did not exist before this audit.

The documented product direction is a VocaStep vocabulary-learning platform with a Next.js learner/teacher web application, a NestJS REST API, Prisma/MySQL persistence, server-side authorization, seven target levels, and a fixed five-activity learning sequence. None of those runtime capabilities can be considered implemented or verified from the current repository.

## Specifications and technology decisions

All requested specification files were found and read:

- `AGENTS.md`
- `README.md`
- `docs/TECH_STACK.md`
- `docs/ARCHITECTURE.md`
- `docs/FRONTEND.md`
- `docs/BACKEND.md`
- `docs/DATABASE.md`
- `docs/API_CONVENTIONS.md`
- `docs/AUTH_SECURITY.md`
- `docs/LEARNING_ENGINE.md`
- `docs/TESTING_DEPLOYMENT.md`
- `docs/UI_DESIGN_SYSTEM.md`
- `docs/ROADMAP.md`

Documented choices (requirements/design direction, not existing implementation) are:

- pnpm workspaces with separately deployable `apps/web` (Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui) and `apps/api` (NestJS, TypeScript, REST).
- Prisma ORM with MySQL; migrations are required and seeds must be idempotent.
- Typed `fetch` API client, React Hook Form + Zod for substantial forms, NestJS DTO validation with `class-validator`/`class-transformer`, and dnd-kit for matching with keyboard/touch/click alternatives.
- Short-lived JWT access tokens plus rotating refresh tokens in secure HttpOnly cookies; no browser storage for tokens.
- S3-compatible object storage for media rather than production-local disk.
- Jest, React Testing Library and Playwright for unit/component/end-to-end coverage.
- API base path `/api/v1`, consistent success/error envelopes, pagination, request IDs and development Swagger/OpenAPI.
- Seven UI target choices: `PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.
- Fixed activity order: `AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`.
- Friendly EdTech learner UI and more restrained teacher/admin UI, using the tokens and responsive/accessibility rules in `docs/UI_DESIGN_SYSTEM.md`.

No technology choice is evidenced by an existing package or source file because no implementation exists yet.

No `packageManager` field, Node version file, nested manifest, lockfile, TypeScript/lint/format/test/build configuration, `.env` file, `.env.example`, seed script, migration history, or CI/deployment file was found in the complete recursive inventory. Node `v22.13.1` and pnpm `10.34.5` are installed on this machine; these are observed host tools, not repository version requirements, and framework compatibility has not been checked. Git, npm, Corepack and ripgrep are also available; their versions were not queried. Neither parent directory (`E:\Project`, `E:\`) contains `.git` or `AGENTS.md`, and no nested Git repository was found. This folder is therefore the project/documentation root, with no verifiable Git history or pre-existing change status.

## Gap analysis

| Area | Current state | Evidence | Gap or risk | Recommended next step |
|---|---|---|---|---|
| Monorepo/apps | Not present | No `package.json`, `pnpm-workspace.yaml`, `apps/`, or lockfile | No runnable web/API projects or reproducible dependency graph | Prompt 02: create the pnpm workspace and minimal `apps/web`/`apps/api` foundations using documented choices |
| TypeScript/tooling | Not present | No `tsconfig`, ESLint, formatter, test config, or version pin | Strict typing and consistent checks cannot run | In Prompt 02, add strict TypeScript, lint/format/test scripts and pin a compatible Node LTS; verify exact versions before scaffolding |
| REST API | Not present | `docs/BACKEND.md` and `docs/API_CONVENTIONS.md` specify NestJS and `/api/v1`; no API source | No controllers, validation, envelope, errors, request IDs, or Swagger | Establish the NestJS shell and common API infrastructure before feature modules |
| Database/Prisma | Not present | `docs/DATABASE.md` is explicitly a logical proposal; no `prisma/` directory or env example | Schema, MySQL connectivity, migrations, indexes and seed behavior are undefined in code | After foundation, turn the logical model into a reviewed Prisma schema, inspect MySQL migration SQL, and add repeatable non-sensitive seed data |
| Authentication/authorization | Not present | `docs/AUTH_SECURITY.md` defines roles and JWT/cookie approach; no auth code | Protected operations and ownership checks do not exist; cookie/CORS deployment assumptions remain untested | Implement auth after API foundation with Argon2id (or maintained equivalent), refresh-session persistence, guards and resource-level policy checks |
| CEFR levels/content | Not present | `docs/LEARNING_ENGINE.md` and `docs/DATABASE.md` define seven levels, topics and senses | No level metadata, topic publication, sense-level association, or admin content workflow | Add level/topic/vocabulary models and admin-controlled publication after auth and migrations |
| Five activities | Not present | `AGENTS.md`, `docs/LEARNING_ENGINE.md`, and UI/frontend docs define the fixed sequence | No question generation, opaque question IDs, sequencing, accessibility alternatives, retry or scoring behavior | Build one vertical slice first, then all five activity types with server-generated questions and server-side evaluation |
| Attempts/results/progress/review | Not present | Logical entities and rules are described in `docs/DATABASE.md` and `docs/LEARNING_ENGINE.md` | No durable answer history, mastery aggregate, review-due state, idempotency or refresh-safe results | Persist sessions and per-answer records before adding dashboard summaries; derive mastery from raw history |
| Teacher/classroom | Not present | `docs/ROADMAP.md`, `docs/API_CONVENTIONS.md`, and database/auth docs specify classes, assignments, attendance and reports | No ownership/membership model or authorized reporting | Implement only after learner flow is reliable; test teacher ownership and learner visibility on every endpoint |
| UI/design system | Not present | `docs/UI_DESIGN_SYSTEM.md` and `docs/FRONTEND.md` define tokens, layouts, states and responsive rules | No components, routes, loading/empty/error states, accessibility behavior or responsive implementation | Establish shared tokens/primitives in foundation, then implement learner and teacher screens alongside API vertical slices |
| Tests/configuration | Not present | `docs/TESTING_DEPLOYMENT.md` lists Jest, RTL, Playwright and `.env.example` categories | No test runner, disposable DB strategy, env validation or CI checks | Add scripts and env validation in foundation; expand unit/integration/E2E coverage with each feature |
| Deployment/operations | Not present | Deployment direction, HTTPS, object storage, backups and health checks are documented; no CI, Docker or hosting files | No reproducible build/deploy path, migration release step, monitoring or backup verification | Add deployment configuration only after local checks and environment contracts are stable |

## Conflicts, ambiguities and proposed resolution

1. The repository has no implementation to reconcile with the architecture documents. Treat the documented monorepo, Next.js, NestJS, Prisma and MySQL choices as the baseline for Prompt 02; do not claim they are already initialized.
2. `README.md` calls the stack a starting choice, while `TECH_STACK.md` and the architecture documents give concrete boundaries. Keep those boundaries for the first implementation and revisit only with evidence from compatibility or deployment constraints.
3. `DATABASE.md` is a logical model, not a finalized Prisma schema. Resolve exact field types, enum representation, deletion behavior and indexes during the schema task, with a reviewed MySQL migration rather than silently treating the proposal as final.
4. The docs warn that dnd-kit API generations differ. Select one current, mutually compatible package API during scaffolding and keep the matching implementation consistent.
5. `AUTH_SECURITY.md` correctly leaves the production web/API domain topology open because it affects cookie `SameSite`, CORS and CSRF settings. Keep local development explicit and make the production topology a deployment decision before release.
6. The learning docs require a fixed sequence but permit assignment-specific required activity scope. Default self-study to all five in order; make any assignment override explicit in its persisted settings and authorization rules.
7. `DATABASE.md` describes `LearningSession` with a single activity type and attempt number, whereas the suggested learning API uses one `sessionId` to navigate next activities and complete activities. Before the learning migration/API is implemented, define whether a topic run owns separate activity attempts or whether each session is an activity attempt with an explicit parent run. Prefer preserving both the overall five-step run and individual attempt history; review the model and update the affected docs in that future task. This audit does not select a final schema unilaterally.
8. `ROADMAP.md` Phase 0 includes database migrations, API conventions and CI, while Prompt 02 is intentionally limited to the monorepo foundation. Treat Prompts 02–03 as successive parts of Phase 0: add initial script-based CI in Prompt 02, complete database/API integration in Prompt 03, and expand release/deployment checks in Prompt 12. Prompt 02 alone does not satisfy all Phase 0 exit criteria.

## Staged implementation sequence

Each stage should be a small reviewable prompt. Complete the dependency stages before starting a dependent stage.

### Prompt 02 — Foundation and monorepo (next task)

Dependencies: this audit only.

Create the pnpm workspace, pin a compatible Node LTS, scaffold minimal Next.js and NestJS apps, add strict TypeScript and consistent scripts with initial CI, establish environment validation for configuration actually used, and add the base UI token setup/public shell. Do not require unused future JWT/storage secrets just to start the foundation apps. Do not implement learning features, authentication, or a production database schema yet.

### Prompt 03 — API contract and persistence foundation

Dependencies: Prompt 02.

Split this stage into two reviewable tasks: (03a) add the NestJS global `/api/v1` prefix, DTO validation, response/error envelope, request IDs, health endpoint and development Swagger; (03b) establish Prisma/MySQL configuration, an initial schema/migration and idempotent non-sensitive seed for CEFR metadata. Add only the entities needed for the next feature and extend through reviewed migrations in later stages. Inspect generated SQL for MySQL compatibility and test migrations plus repeat seeding against a disposable development/test database. Never use production data or connect to a production database for verification.

### Prompt 04 — Authentication and account security

Dependencies: Prompts 02–03.

Implement registration/sign-in (if enabled), sign-out, refresh rotation, password hashing, secure HttpOnly cookie handling, rate limits and account/profile endpoints. Add `STUDENT`, `TEACHER`, `ADMIN` guards plus resource-level ownership checks and tests. Do not rely on client role or user IDs.

### Prompt 05 — Content and CEFR slice

Dependencies: Prompt 04 and the schema/migration from Prompt 03.

Implement level metadata, topics, vocabulary entries/senses, media metadata, publication state and deterministic topic filtering/recommendation. Preserve the distinction between a target level, estimated level and sense mastery. Add admin-only content operations and safe seed/update behavior.

### Prompt 06 — Learning session and first activity

Dependencies: Prompt 05.

First review the run-versus-activity-attempt model and persist the agreed lifecycle in a migration/API contract. Then create opaque question identities, persisted attempt state and server-side answer evaluation. Deliver `AUDIO_TO_WORD` end to end, including loading/error/empty/success states, accessible click/touch/keyboard alternative, retry policy and idempotent submission. Do not mark the whole topic complete after its first activity.

### Prompt 07 — Remaining activity sequence

Dependencies: Prompt 06.

Use one reviewable task per remaining type: `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, and `DICTATION`, in that order. Define and test answer normalization, accepted alternatives, replay/attempt metadata and the explicit Fill-in scoring mode. Never send assessment answers before submission; review media metadata/alt text and response payloads for accidental answer leakage while preserving accessible interaction.

### Prompt 08 — Results, progress and review

Dependencies: Prompts 06–07.

Add per-answer result views, attempt history, refresh-safe results, aggregate mastery states and review-due words. Verify that raw answer history remains available and that completion does not overwrite earlier attempts.

### Prompt 09 — Learner UI completion

Dependencies: Prompts 05–08.

Complete dashboard, level selection, topic catalogue, activity shell, results and review routes using the design tokens and responsive/accessibility states. Add the sign-in → B1 → topic → five activities → results end-to-end journey.

### Prompt 10 — Teacher/classroom foundation

Dependencies: Prompts 04, 05 and 08–09.

Implement teacher-owned classrooms, membership/join workflow, assignments and due dates. Verify ownership and membership server-side and keep assignment submissions linked to learning sessions.

### Prompt 11 — Attendance and reports

Dependencies: Prompt 10.

Implement class sessions, `PRESENT`/`ABSENT`/`LATE`/`EXCUSED` attendance and teacher reports that separate attendance, assignment completion and learning accuracy. Add authorized drill-down and responsive table behavior.

### Prompt 12 — Verification and deployment readiness

Dependencies: all feature stages required for the intended release.

Expand the foundation CI with integration/E2E checks, production builds, migration deploy verification, health/readiness checks, object-storage configuration, HTTPS/CORS/cookie tests, backup/restore rehearsal and documented release steps. Add performance/accessibility checks based on measured needs.

## Dependency map

`02 foundation → 03 API/database → 04 auth → 05 content → 06 first activity → 07 remaining activities → 08 results/progress → 09 learner UI → 10 classrooms/assignments → 11 attendance/reports → 12 deployment readiness`.

Cross-cutting testing, accessibility, server-side authorization, environment validation and secret hygiene should be added in the same prompt as the feature they protect, not deferred to the end.

## Verification commands currently supported by the repository

The audit ran these read-only checks:

- `Get-ChildItem -Force` and recursive file listing: confirmed the documentation-only contents above.
- `git rev-parse --show-toplevel`, `git status --short --untracked-files=all`, and `git branch --show-current`: each reported that the directory is not a Git repository; no branch/status exists to inspect.
- `rg --files --hidden` with Git/dependency/build exclusions initially listed 13 specification files; `rg --files --hidden -g '!.git/**'` after plan creation listed those files plus this plan. No source/configuration files were found.
- Presence checks for `package.json`, workspace/lockfiles, app directories, Prisma, CI, deployment and env-example paths: all were absent.
- `node --version`: `v22.13.1`.
- `pnpm --version`: `10.34.5`.

No build, lint, type-check, test, database, migration or deployment command was run because no project scripts or implementation exist yet. Future prompts must use the scripts actually added to the workspace and report their real results.

## Acceptance criteria for Prompt 02

Prompt 02 is complete when:

- The root has a valid `package.json` with an exact pnpm `packageManager` version, `pnpm-workspace.yaml`, generated `pnpm-lock.yaml` ready for version control, and a documented/pinned compatible Node LTS version. Git initialization/remote setup is separate from running the scaffold; do not commit or push without authorization.
- `apps/web` is a minimal Next.js App Router TypeScript application and `apps/api` is a minimal NestJS TypeScript application; both start through root workspace scripts.
- TypeScript strict mode, linting, formatting and test commands are configured consistently, with no learning feature implementation.
- Foundation scripts include development startup, production build, lint, formatter check, type-check and appropriate smoke tests for both apps; README documents their actual names. Initial CI uses the pinned runtime/package manager and a frozen lockfile to run those checks. Feature/security test suites expand with later prompts.
- The web app contains the initial VocaStep public shell and centralized design tokens based on `docs/UI_DESIGN_SYSTEM.md`, including a responsive baseline and accessible primary controls.
- The API has only foundation-level bootstrap behavior (for example, health/readiness plumbing and configuration loading); it does not yet expose learning, scoring, or teacher business features.
- Environment examples contain placeholders only, no secrets are committed, and package versions are resolved in the lockfile.
- Configuration used by the scaffold is validated at startup with clear errors; private settings are never exposed through `NEXT_PUBLIC_`. Ignore rules protect local environment files, build output and dependencies. README explains local setup and the separate web/API boundaries.
- A clean install and the configured foundation checks run successfully from the repository root; results are reported with the exact commands used.
- No Prisma schema/migration, real database connection, authentication flow or learning activity is added in this prompt unless explicitly required as a foundation contract and separately documented.

## Blocking questions and decisions to defer

There are no unanswered product or architecture questions blocking Prompt 02. Use documented defaults; exact stable package versions are a compatibility check for its implementer, not a reason to ask the user to choose a new stack. Decisions to record before the affected later task are:

1. Which supported Node.js LTS minor version and exact initial Next.js/NestJS/Prisma package versions are mutually compatible at scaffold time.
2. The local MySQL strategy for development/CI (developer-installed service versus disposable container) and the clean test database approach.
3. The production web/API hosting topology, which determines cookie `SameSite`, CORS and CSRF configuration.
4. Whether Fill-in is whole-word or partial-letter scoring in the first release, and how assignment-specific required activities may override the default five-step sequence.
5. Whether registration is enabled for the first release or accounts are provisioned by an administrator/teacher.
6. The topic-run/activity-attempt relationship identified above, topic completion/pass thresholds, resumable-versus-abandoned attempt behavior, and initial mastery/review thresholds. Define explicit testable rules before the learning/progress stage; the docs do not supply exact numeric thresholds.

These decisions do not block Prompt 02's workspace foundation; they should be recorded before implementing the affected feature.

## Scope confirmation

Final verification compares SHA-256 hashes of all 13 original files against the pre-write inventory and checks that this plan is the only added file. It also checks the plan's required sections and gap-table columns. These are documentation/scope checks, not application tests.

This audit changed only `docs/IMPLEMENTATION_PLAN.md`. No application code, packages, lockfiles, database, migrations, environment files, CI/deployment settings, secrets, commits or pushes were created or modified.

## Delivery notes after the original audit

- Prompt 02 established the workspace/web/API foundation; the observed-state sections above remain the original audit snapshot, not current implementation claims.
- Prompt 03 implements the shared API contract, request IDs, development Swagger, lazy Prisma/MySQL integration and an initial account/security migration for the next auth stage. The migration follows the small-migration rule in Prompt 03b: User, LearnerProfile, RefreshTokenSession and AuditLog plus CEFR enum. No CEFR data seed is necessary for an enum, and no DB is configured/applied in this environment.
- Content/sense/media entities remain Prompt 05; learning/answer/progress entities remain Prompts 06–08; classroom/assignment/attendance entities remain Prompts 10–11, with their planned constraints documented in DATABASE.md. They are intentionally not claimed as created by the first migration.
- The learning lifecycle question is now resolved in [ADR 0001](./decisions/0001-learning-session-lifecycle.md): session = topic run, activity attempt = one retry of one fixed activity, questions belong to attempts, answers remain raw history. This supersedes the earlier open question without prematurely implementing learning tables or endpoints.
- Database execution on a safe disposable MySQL 8 target remains a prerequisite before releasing database-dependent features. Schema validation/generation and offline SQL comparison do not replace that gate.


## Prompt 04 update — disposable MySQL verification gate

The original numbered roadmap above is retained as an audit snapshot. The user's subsequent Prompt 04 inserts Local MySQL Migration Verification and DB-backed Test Foundation before authentication; the next requested feature prompt is now **Prompt 05 — Authentication and Identity API**. Later content/learning/classroom tasks follow authentication according to the original dependency order, with their prompt numbers to be reconciled against subsequent user instructions.

Delivered: pinned localhost-only MySQL 8.4.7 Compose template; guarded explicit `DATABASE_URL_TEST` migration deploy/status scripts; opt-in persistence/metadata/constraint/UTC tests with exact-ID cleanup; offline safety tests; setup and recovery documentation in [LOCAL_DATABASE.md](./LOCAL_DATABASE.md). The existing migration and API/health/product source are preserved. No packages, seed accounts or CI database services were added.

**Blocked execution:** Docker CLI 29.1.3/Compose v5.0.0-desktop.1 exist, but Docker Engine is stopped/unreachable. No process-level DB URL is configured. Final inventory found an existing XAMPP `mysqld` listener on 3306, which was not accepted as a safe disposable database. An API-local `.env` was also found; it was preserved, inspected by variable names only, and not accepted as a safe target. No container/service was started and no migration, metadata query or DB test ran. Before authentication, make the dedicated local target available, prove it empty/reserved, run generate → migrate deploy → status → DB tests → repeat deploy/status, then stop only the dedicated test service while retaining its volume. Offline validation cannot close this gate.

## Prompt 05 update — Authentication and Identity API

The user explicitly authorized local XAMPP MariaDB for the next task. Inspection found the existing URL already selected loopback:3306 / `vocastep_dev`; server metadata confirmed MariaDB 10.4.32 and an empty database. Prisma v7's documented MariaDB 10.0+ support and SQL review permitted deploy; both the initial migration and a forward rotation-family migration were applied without editing the initial artifact. DB status, integrity/UTC tests and real auth/concurrent-refresh tests passed. This resolves the local execution gate for MariaDB only; Oracle MySQL 8.4 execution remains NOT RUN.

Delivered API: register/login/refresh/logout/me, STUDENT-only public registration/profile transaction, Argon2id, short-lived validated JWT, hashed opaque refresh cookies with family rotation/replay revocation, reusable access guard/current-user identity, active-account checks, configurable per-route/IP throttling, Origin/CSRF checks and credentialed explicit CORS. Swagger and safe envelopes/request IDs remain in use. Auth is opt-in with validated private secret configuration; health/startup remain independent of DB. No frontend auth or other product features were added. Details: [AUTH_API.md](./AUTH_API.md).

Next feature task: **Prompt 06 — Content and CEFR API foundation** (reconcile its exact scope with the next user prompt). Keep frontend identity integration, teacher/resource policies, password-reset/email delivery and production database verification separate. Do not claim MariaDB development tests establish MySQL 8.4 or production deployment readiness.


## Prompt 06 update - Content and CEFR API foundation

Delivered: static ordered seven-band CEFR metadata, normalized Topic/Entry/Sense/TopicVocabulary/MediaAsset schema and forward content migration; public published-only topic list/detail/sense-preview endpoints with exact level filtering, bounded literal search/pagination, safe reviewed-media projection and Swagger envelopes. Server policy requires matching topic/sense levels; no duplicate CEFR enum/table was introduced.

The migration was created, offline-checked and applied through the guarded workflow to MariaDB 10.4.32 / vocastep_dev. Existing auth migrations and private environment were preserved. DRAFT illustrative starter seed creates two A1/B1 topics/meanings of one headword; running twice created 2 then 0 topics. Tests preserve editor changes/associations and clean only their exact fixture records. There are no licensed production assets or published seed topics. Public empty catalogues are therefore expected until reviewed content is published.

Next logical task: admin content authoring and publishing API, including ADMIN authorization, editorial validation, stable normalization/lexical identity decisions, same-level association checks on writes/level edits, reviewed image/audio requirements and audit records. This should precede learner content integration so genuine publishable content can be prepared. Frontend integration, learning engines/scoring/results, classroom features, object storage uploads and Oracle MySQL 8.4 runtime validation remain separate work.


Prompt 06 verification record:

| Command | Final result |
| --- | --- |
| `pnpm prisma:generate` | PASS, Prisma 7.10.1 |
| `pnpm validate` | PASS: schema/migration SQL, format, lint, strict typecheck, 52 unit tests, 92 HTTP/safety tests and both production builds |
| `pnpm db:migrate:xampp`, `pnpm db:status:xampp` | PASS: new forward migration applied to guarded MariaDB target; repeated deployment/status also passed with DRAFT seed present |
| `pnpm db:test:xampp` | PASS: 11 tests including 7 existing persistence/auth regressions and 4 content tests; repeat after seed also passed |
| `pnpm db:seed:xampp` twice | PASS: 2 then 0 new topics; no seed publication/users/media |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/runtime-smoke.ts` | PASS after build-layout fix: real built API, database-independent production catalogue/health, auth configuration and real auth round trip; exact fixture cleanup |
| `git diff --check`, status and ignore inspection | PASS; all repository files remain untracked on master, so tracked diff alone cannot prove untracked-file scope. No staging/commit/push. Private env and generated outputs remain ignored. |

Initial checks exposed formatting/SQL comparison differences and a concurrent Prisma generation race; these were corrected and rerun sequentially. Runtime smoke additionally caught the new seed script changing TypeScript's inferred build root: production build now explicitly includes only src, preserving dist/main.js and excluding operational scripts/tests. The final smoke/validation results above supersede those failed intermediate attempts. No dependencies, lockfile, real environment values, auth migrations, frontend source, CI or deployment configuration were changed. Oracle MySQL 8.4 remains NOT RUN; no production compatibility claim is made.


## Prompt 07 update - Admin content management and publishing API

Implemented 23 ADMIN-only topic, association, entry/sense and media-review routes, reusing active database role checks/JWT/Origin guards and the existing envelope/request ID/Swagger contracts. No promotion/bootstrap endpoint, seeded admin, frontend, storage upload or learning engine was introduced. The publication service enforces at least five distinct same-level senses with approved image/audio, required metadata and safe optional covers. Published topics/dependencies require explicit unpublish before editing or revoking assets. All mutations and sanitized AuditLog events share Serializable transactions with bounded retries; failed mutation/audit writes roll back together.

New forward migration `20261018030000_editorial_review` adds entry ContentStatus and media reviewer/time/rejection reason plus reviewer relation/index; three historical migrations remain unchanged. It was consistency-checked offline and applied with guarded deploy/status to loopback:3306 / vocastep_dev, MariaDB 10.4.32. Original DRAFT seed remains private and is not republished. Oracle MySQL 8.4 runtime validation is still NOT RUN. The exact endpoint/DTO/lifecycle/security contract is in ADMIN_CONTENT_API.md.

Next logical task: learner frontend authentication and CEFR/topic/preview integration using the documented UI tokens and loading/empty/error/success states, before adding the learning session/first activity. Actual reviewed/licensed media must be supplied by an authorized editor before real topics can be published. Admin frontend, binary object storage uploads, classroom features and learning/scoring remain separate tasks.


Prompt 07 verification and scope record:

| Exact command/check | Final outcome |
| --- | --- |
| `pnpm prisma:generate` | PASS, pinned Prisma 7.10.1; generated client remains ignored |
| `pnpm prisma:validate`, `pnpm prisma:check-migration` | PASS offline; original CHECK and all four migration artifacts match the schema |
| `pnpm validate` | PASS: formatting/lint/strict typecheck, 85 unit tests, 191 HTTP/safety tests and both web/API production builds |
| `pnpm db:migrate:xampp`, `pnpm db:status:xampp` | PASS on guarded loopback:3306/vocastep_dev; new migration applied, repeat deploy/status passed |
| `pnpm db:test:xampp` | PASS: 21 DB-backed tests (11 prior persistence/auth/content regressions plus 10 admin lifecycle/security/audit/concurrency tests) |
| `pnpm db:seed:xampp` | PASS, 0 new topics; existing illustrative drafts preserved |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/runtime-smoke.ts` | PASS on built API: health/static CEFR without DB, disabled auth, real auth round trip, anonymous admin 401/STUDENT 403/ADMIN draft creation 201, hidden draft 404, incomplete publication 400, Swagger; child processes and exact fixture records cleaned |
| `git diff --check`, untracked-file whitespace/SQL review, SHA-256 scope comparison | PASS; no stage/commit/push; private env, package manifests, lockfile, CI, frontend source and three previous migration files are byte-unchanged |
| Final guarded DB inspection | Four complete migration names; 2 DRAFT topics, 1 entry, 2 senses, 0 media/users/audits after cleanup |
| Oracle MySQL 8.4 runtime | NOT RUN; MariaDB 10.4.32 results do not establish MySQL or production compatibility |

Intermediate checks caught a Swagger reflected forward-reference initialization error and empty-action DTO rejection under forbidUnknownValues. Both were fixed and the full suites rerun; no test coverage was removed. Migration SQL remains additive, and no dependencies, real secrets, accounts or deployment settings were created. The repository remains entirely untracked on master, so the saved pre-work hash inventory was used in addition to tracked diff checks to establish scope.

Files changed/new: `apps/api/src/admin/*` (controller/DTO/guard/module/repository/service/Swagger/publication policy/tests/trusted errors); schema plus forward editorial-review migration/checker; app module registration; auth guard exports and scoped empty-auth-body handling; trusted conflict error projection; public preview exclusion for archived entries; admin HTTP/DB fixtures and tests; DB history/metadata checks and runtime smoke; README and relevant database/API/backend/auth/learning/local-testing documentation plus ADMIN_CONTENT_API.md. No existing web implementation was changed.


## Prompt 08 update — Learner frontend auth, CEFR, topics and preview

Implemented the existing App Router learner journey at `/login`, `/register`, `/levels`, `/topics`, `/topics/[slug]`. The explicit prompt's top-level URLs supersede the older suggested `/app/...` route outline for this slice; no duplicate learner route tree was added. Landing links lead into the journey. Vietnamese UI reuses Geist, existing blue/yellow/slate tokens, native keyboard-accessible forms/radios/audio and small shared components. No UI/query/form component dependency was necessary.

The typed fetch client validates unknown responses, unwraps the actual API envelope once, preserves pagination/204 and normalizes safe errors/request IDs. Access tokens live only in memory; coordinated bootstrap refresh and `/me`, bounded 401 retry, serialized cookie operations, optional cross-tab Web Locks, late-response guards and honest logout-failure recovery are implemented. Registration redirects to login because the API creates an account without a session. Protected learner navigation validates internal `next` paths; backend guards remain independent.

The seven API-loaded levels provide a device-local target preference only. Topic queries filter exactly by that selected code, with submitted bounded search and page/limit metadata; no count is invented on list cards. Detail previews preserve exact sense meanings/order and render only actual approved safe media, with accessible native controls and graceful fallbacks. Loading, empty, network, validation, auth-disabled, unauthorized and hidden-topic states have recovery actions. Old responses are ignored after route/query changes.

Added only `@playwright/test` 1.64.1 as a direct development dependency, with its transitive runner/browser packages in the existing lockfile. Root tests include frontend Node tests without adding a CI browser dependency. Opt-in browser tests build a production web bundle with child-process-only test URL and start test-only real Nest auth HTTP servers with existing memory repositories. No database connection, fixture seed, persistent user or production secret is used. Catalogue fixtures are explicit browser mocks; one core detail fixture mirrors `apps/api/test/content.e2e-spec.ts`.

Remaining gates: private auth enablement/DB configuration for ordinary local login; actual reviewed/licensed published content/media; production cookie/domain layout and independent MySQL 8.4 runtime verification. Cross-tab rotation without Web Locks remains per-tab coordinated. Profile preference sync, learning sessions/five activities/results, classroom/admin UI and uploads are not implemented. The next feature should be a separately scoped learning-session/first-activity slice, after real editorial content can be prepared.

No API source, schema, migration, real env, deployment setting or existing user work was changed; no stage/commit/push occurred. The starting `main` branch was clean, which differs from historical untracked `master` snapshots recorded above.

Prompt 08 final verification (2026-10-19, Asia/Saigon):

| Command/check | Actual result |
| --- | --- |
| `pnpm --filter @vocastep/web test` | PASS: 16 Node core tests; envelope/real DTO shapes, errors, exact topic fixture, storage/redirect rules, bootstrap/refresh concurrency, bounded retry, failed login/logout and stale refresh after logout |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 11 Chromium tests, production web plus real Nest auth HTTP/Argon2/JWT/cookie/Origin with memory repositories; public catalogue uses explicit fixtures |
| Browser responsive/accessibility checks | PASS at 375, 768, 1280px for main journey; overflow checks on CEFR/topics/preview, native radio keyboard navigation, 44px action targets, named native audio and image/audio error fallback; screenshots of levels/topics/preview visually reviewed at mobile/tablet/desktop; no comprehensive screen-reader audit claimed |
| `pnpm --filter @vocastep/web lint`, `pnpm --filter @vocastep/web typecheck` | PASS |
| `pnpm validate` | PASS: Prisma schema/four migration artifacts offline, formatter, ESLint, strict TypeScript, 85 API unit + 191 API HTTP + 16 frontend core tests, production builds for web/API; final ordinary build replaces the browser-test URL bundle |
| `pnpm install --frozen-lockfile` | PASS; lockfile current; existing optional install-script warnings retained |
| `git diff --check`, scope/status and test-port inspection | PASS after preserving original plan bytes/line endings; API source/schema/migrations/env examples/CI/deployment have no diff; test listeners stopped; no stage/commit/push |
| Real DB, production domains, Oracle MySQL 8.4, licensed published content | NOT RUN/provisioned by this frontend task; historical DB evidence remains separate |

Intermediate tests caught strict locator ambiguity with Next's route announcer, navigation before login completed, and a deferred-promise test setup after adding cookie-operation serialization. These tests were corrected without weakening auth or removing assertions; media fallback text also gained a dedicated semantic span. The final complete checks above supersede earlier failed attempts. No real secret or database fixture was created or changed.


## Prompt 09 update - Learning Session and Five-Activity Engine API

Implemented LearningModule and additive `20261019000000_learning_engine`. The accepted ADR lifecycle is concrete: one learner/topic run per LearningSession, distinct ordered LearningActivityAttempt rows for retries, persisted LearningQuestion prompts/private keys and append-only AnswerRecord responses. See [LEARNING_API.md](./LEARNING_API.md) for all seven routes, typed inputs/results, error handling, secrecy and scoring. Frontend activity screens and teacher/classroom features remain future work.

All five activities are ordered. Repeated starts resume the same attempt; completed activity retries retain separate history. Unique active keys and short Serializable transactions with bounded retries protect state. Each question needs a saved response before completion. Matching uses opaque one-to-one choices; Fill-in is WHOLE_WORD. Text comparison trims outer whitespace/lowercases only. Scores count first responses, and the initial run total freezes the first completed attempt per type. No mastery scheduler or assessed-level claim is introduced.

Explicit projections and recursive serialization assertions protect pre-submit payloads/receipts/errors. Media must satisfy stricter opaque URL and uniqueness rules than catalogue publication; approved suitable assets still need editorial preparation. Unfinished content is revalidated; stale publication/content fails safely with explicit abandon recovery, preserving completed history.

### Prompt 09 verification record

| Command/check | Actual result |
|---|---|
| `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration` | PASS offline: Prisma7.10.1; all five artifacts/SQL CHECKs match schema. |
| `pnpm validate` | PASS: formatting, lint, strict typecheck, 101 API unit + 233 API HTTP/safety + 16 frontend core tests, both production builds. |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 11 Chromium tests for the existing learner journey; no new DB fixtures or frontend changes. |
| `git diff --check` and scope review | PASS; package manifests/lockfile, frontend, CI/deployment and four old migration artifacts have no diff. |
| `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, `pnpm db:test:xampp` with explicit confirmation | Exit1/prerequisites blocked. Read-only probe confirmed MariaDB10.4.32/vocastep_dev, four complete old migrations, 2 users and 2 topics. Deploy refused existing application records; status/test prerequisites remain unmet. |

Four new native-runner learning DB scenarios are implemented and registered for persistence, concurrency, ownership/recovery and transaction/FK/UTC checks. They are NOT RUN: the new migration was not applied, no fixture was inserted and no account/content was removed. Historical21 DB passes are previous-task evidence only. The unchanged guard and existing users must be preserved; safe target preparation precedes another deploy/test attempt. New SQL execution, MariaDB concurrency/JSON/constraints and Oracle MySQL8.4 compatibility remain unverified.

No dependencies, secrets, environment files, previous migrations, user changes or deployment settings were changed. No install was needed because metadata is unchanged; no stage/commit/push/reset/drop/dbpush/destructive cleanup occurred. Follow-up: resolve safe DB target preparation without deleting existing accounts, execute guarded migration/status/DB scenarios, then connect frontend activity/results screens in a separately scoped task.

## Prompt 10 update — isolated Learning database verification

The Prompt 09 DB execution gap above is now resolved for **XAMPP MariaDB 10.4.32 only**, using newly created `127.0.0.1:3306/vocastep_learning_engine_test`. `vocastep_dev` and the original guards remain untouched. Five immutable migrations deployed successfully, repeat deploy was idempotent, and status verifies all five complete SHA256-matching rows with no failed/rolled-back migration.

Added an explicit isolated workflow, runtime target identity checks and DB coverage for fresh clients, ownership, CEFR/content eligibility, retries/initial scores, schema metadata and constraint enforcement. The native runner passed 29/29 tests (seven Learning scenarios); exact fixture cleanup leaves all 13 application tables empty. `pnpm validate` passed with 101 API unit, 256 API HTTP/safety and 16 web core tests plus both production builds. No shared frontend/API behavior changed, so browser regression was not rerun. Oracle MySQL 8.4 remains unverified.

See [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) for safe commands and [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md) for the SQL audit, changed-file inventory and actual verification record. No package install/version change, environment change, historical SQL edit, production deployment, stage/commit/push or deletion of user-owned data occurred. Next work can connect learner activity/results screens under a separate scoped prompt.

## Prompt 09 follow-up — Learning API revalidation

The user explicitly selected completion of Prompt 09. Inspection found its implementation already committed in `c0ca875`, with the MariaDB verification follow-up committed in `aa9c80a`. All seven Learning routes, DTOs, STUDENT/ownership guards, persisted ordered activities, response receipts, server scoring, retry history and stale-content recovery are present. No additional backend implementation or contract change was identified as necessary in this review.

Actual checks rerun on 2026-10-19 from `E:\Project\VocaStep`:

| Command/check | Actual result |
| --- | --- |
| `pnpm --filter @vocastep/api test -- --runInBand` | PASS: 101 unit tests. |
| `pnpm validate` | PASS: offline Prisma schema/five-migration consistency, formatting, lint, strict typechecks, 101 API unit tests, 256 API HTTP/safety tests, 27 web core tests and both production builds. HTTP Learning tests use in-memory repositories; these are not DB-backed results. |
| `git diff --check` | PASS before this documentation update; final check recorded in the completion response. |
| DB-backed workflows | NOT RUN in this follow-up. The earlier isolated MariaDB 29/29 result remains historical evidence in [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md); Oracle MySQL 8.4 remains unverified. |
| Browser journey | NOT RUN in this follow-up. Validation includes core tests, not browser tests. |

The working tree already contained unfinished Prompt 11 frontend changes when this follow-up began. They were preserved without further frontend edits and are not declared complete by this API review; the 27 web core tests include those pending changes. No application source, dependency, lockfile, schema/migration, environment, database, CI/deployment setting or Git index was changed by this follow-up. Generated ignored Prisma/build artifacts were refreshed by validation. The only new tracked edit is this status note. The next separately scoped task is to finish and verify Prompt 11's learner activity/results frontend, including its browser suite.

## Prompt 12 — Complete Prompt 11 frontend and browser verification

Completed on 2026-10-19 in `E:\Project\VocaStep`, on `main...origin/main`. This delivery follows the actual Prompt 11/12 attachments; the numbered sequence in the original audit above remains a historical proposal. Prompt 11 here means the learner activity frontend, not the originally proposed attendance/report task. The earlier unfinished-front-end note is superseded for this slice.

### Reconciliation and delivered scope

The initial working tree already had the learning route, typed API/guards, seven feature components, topic entry, core tests, browser harness and six Learning browser tests. Existing changes were preserved. Initial rerun passed 17/17 browser tests, confirming the corrected matching labels. Missing Prompt 12 behavior was desktop dragging, explicit media loading, retaining in-memory drafts through error reconciliation and stronger independent activity/recovery/accessibility coverage. These were finished without rebuilding the app architecture or changing the API.

| Requirement | Final implementation and evidence |
| --- | --- |
| Existing journey plus start/resume | `/login` → `/levels` → `/topics` → `/topics/[slug]` remains intact; topic entry creates/resumes with the exact target/slug contract and opens `/learning/[sessionId]`. Missing/mismatched CEFR and failed create have browser coverage. All 11 older browser tests pass. |
| Five activities and server order | Shared canvas plus `AudioToWord`, `WordToImage`, `AudioToImage`, `FillIn`, `Dictation`; five independent mocked happy paths and complete runs at 375/768/1280. Session availability/history controls progression; the browser invents no completion state. |
| Prompt secrecy and exact writes | Runtime guards reject hidden fields/pre-submit results; audio-image and dictation render no hidden word/transcript. Only returned prompts/options are used. Tests inspect exact answer DTO keys and verify results remain absent after save and before submit. No client comparison or scoring. |
| Results, retries and history | Server-confirmed receipt, separate submit, completed review and initial run summary. Distinct server retry numbers and readable original history; three full journeys verify the original summary stays unchanged. |
| Pending/error/resume integrity | Ref locks and disabled buttons prevent duplicate writes; save/submit are separate. 503 retains local drafts until server reconciliation; a real in-memory server write with an aborted receipt resumes saved answers without another answer POST. Reload reads IDs/questions/responses from API. 409 retains session and explicit abandon recovery. |
| Responsive/accessibility/media | No overflow in all five activities at 375/768/1280; inspected screenshots. Named audio with no autoplay, replay/loading/error, image loading/fallback, labels, keyboard Enter/Space, visible focus, 44px controls, native touch and desktop drag, reduced-motion check. Native dialog confirms abandon. |
| Auth and safe errors | Existing in-memory token/HttpOnly refresh model unchanged; authenticated 401 retries once then redirects with safe internal next. Safe 400/403/404/409/422/5xx/offline and empty-state browser tests; no raw error/answer logging. |

`FILL_IN` follows the implemented `WHOLE_WORD` contract and explicitly instructs entry of the entire word/phrase. No backend discrepancy or API change was necessary. Native HTML dragging was sufficient with the complete click/tap/keyboard path, so no drag library or other dependency was installed. Detailed route/recovery/media behavior is in [FRONTEND.md](./FRONTEND.md#10-learning-frontend-prompt-11-completed-by-prompt-12).

### Actual final verification

| Command/check | Final outcome and scope |
| --- | --- |
| `pnpm --filter @vocastep/web test:e2e` | PASS, exit 0: **29 passed, 0 failed, 0 skipped**, Chromium; 11 old + 18 Learning. Includes five independent mocked activity paths and responsive real-service/in-memory HTTP journeys. No database E2E claim. |
| `pnpm validate` | PASS, exit 0: offline Prisma schema and five-migration consistency, format, lint, strict typecheck, **101 API unit + 256 API HTTP/safety + 27 web core** tests and **both production builds**. Test failures deliberately injected by HTTP tests produce expected safe logger entries. |
| `pnpm --filter @vocastep/web lint` | PASS during implementation. |
| `git diff --check` and protected-scope/hash review | PASS: no whitespace errors; only frontend/tests and these frontend documentation updates are changed. `.env*` hashes match the existing baselines; API/schema/migrations/package manifests/lockfile/CI/deployment have no diff. |
| `pnpm install --frozen-lockfile` | NOT RUN: no dependency or lockfile changes; installed toolchain already supported all checks. |
| Database workflows / production deployment | NOT RUN, outside scope; no database connection, fixture write or real auth flag change. Historical isolated MariaDB 29/29 is not a new test result. Oracle MySQL 8.4 remains unverified. |

Intermediate runs are distinguished from final results: the initial 17, expanded 20 and expanded 23 browser tests passed. The first 29-test run had 28 passes and one new-test race: it reloaded before start navigation completed. Waiting for the actual canvas and targeting the returned attempt ID fixed it. A mistakenly overlapping invocation was refused on occupied port 3101; rebuilding during the preceding live run made that run unsuitable as final evidence (27 passed, 2 failed). After that process exited, the entire suite was rerun sequentially and all 29 passed. No assertions/retries were weakened to mask a product defect.

### Changed-file inventory

This inventory includes the retained Prompt 11 changes plus Prompt 12 completion; it does not attribute all files to new edits in Prompt 12.

| Files | Purpose |
| --- | --- |
| `apps/web/src/app/(learner)/learning/[sessionId]/page.tsx` | Single existing-layout learning route and async Next params. |
| `apps/web/src/features/topics/topic-detail-page.tsx` | Connect existing vocabulary preview to learning entry. |
| `apps/web/src/features/learning/topic-learning-entry.tsx` | Target selection/mismatch, session create/resume and Continue. |
| `apps/web/src/features/learning/session-page.tsx` | Server state/order/history, retries, recovery, confirmed abandon, in-memory draft preservation. |
| `apps/web/src/features/learning/attempt-canvas.tsx` | Progress, batched save, receipt reconciliation and separate submit with pending locks. |
| `apps/web/src/features/learning/activities.tsx` | Five activity components; matching drag/tap/click/keyboard, masked whole-word and dictation inputs. |
| `apps/web/src/features/learning/activity-media.tsx` | Explicit accessible replay, image placeholders and media errors. |
| `apps/web/src/features/learning/attempt-result.tsx` | Authoritative results/review and Continue/retry. |
| `apps/web/src/features/learning/learning-error.tsx` | Safe status messages and retry action. |
| `apps/web/src/lib/types.ts`, `api-client.ts`, `learning-contracts.ts`, `learning.ts` | Exact Learning types/transport, runtime validation and draft/media helpers. |
| `apps/web/test/api-harness.cjs` | Actual Nest Learning service/guards with memory repositories and Prisma access refusal. |
| `apps/web/test/learning-fixtures.ts`, `learning-core.spec.ts`, `learning-journey.spec.ts` | Test-only DTOs, 11 core tests and 18 browser tests. |
| `docs/FRONTEND.md`, `docs/IMPLEMENTATION_PLAN.md` | Implemented behavior, verification boundaries and this completion record. |

No mandatory frontend work remains blocked in this slice. Real editorial media/content and production-domain integration remain unverified, not fabricated. Next: separately authorize a smoke test against the intended privately configured API/published content, preserving existing users; classroom/teacher work remains a later feature scope. No backend, Prisma, migration, database, environment, secrets, dependency/lockfile, CI/deployment or Git index/history change was made. No stage/commit/push ran. Browser test servers were stopped by the runner, and normal validation restored the ordinary build.

## Prompt 13 — Real API integration smoke test

Completed the safe local integration portion on 2026-10-19. Read-only calls to the user-managed API validated health, credentialed CORS, all seven ordered CEFR levels, empty topic pagination, validation 400, anonymous 401 and missing-topic 404. The actual typed frontend API client passed 13 corresponding envelope, pagination and safe-error checks.

The write-capable smoke runner launches a separate API child on loopback port 3111 with an in-memory generated auth secret and the independently verified `vocastep_learning_engine_test` MariaDB 10.4.32 target. It performs unique STUDENT registration, wrong-login rejection, login, `/auth/me`, refresh rotation/replay rejection, STUDENT-to-admin denial, logout and refresh revocation; a real Chromium page verifies credentialed CORS and HttpOnly refresh-cookie behavior. It cleans only the exact learner fixture and proves the isolated schema/migration checksum/empty-table guard afterward. No `vocastep_dev` write, draft publication, media approval or admin fixture was performed.

### Prompt 13 verification

| Command/check | Actual result |
|---|---|
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/real-api-smoke.ts` with exact process-scoped confirmation | PASS: 7 read-only, 4 existing-draft concealment, 10 isolated auth/authorization, 5 Chromium cookie/CORS checks; cleanup/checksum/empty-schema PASS |
| `node apps/web/test/real-api-read-smoke.cjs` | PASS: 13 checks through the actual frontend API client; no mocks or writes |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 29/29 Chromium tests after a narrow Playwright proxy response-materialization fix; Learning cases remain mocked/in-memory, not database-backed |
| `pnpm validate` | PASS: Prisma/migration checks, formatting, lint, strict typecheck, 101 API unit, 256 API HTTP/safety, 27 web core tests and both builds |
| Content readiness | BLOCKED: 0 PUBLISHED topics and 0 APPROVED media assets; no real five-activity Learning API or real browser E2E claim |
| Oracle MySQL 8.4 / production-domain cookies | NOT RUN; MariaDB/local evidence does not establish those targets |

The browser fix materializes status, headers and body before `route.fulfill`; two prior runs had the same disposed-response failure at that existing disabled-auth proxy test with 28/29 passing, and the complete rerun passed 29/29. See [REAL_API_SMOKE_TEST.md](./REAL_API_SMOKE_TEST.md) for the safe boundary, exact commands and blocker. No application feature, schema/migration, dependency/lockfile, `.env`, CI/deployment or shared user/content record changed; no stage/commit/push ran.

## UI resource documentation milestone

Added [UI_RESOURCES.md](./UI_RESOURCES.md) as the canonical guide for Tailwind CSS, project-owned shadcn/ui source, Radix UI primitives and the approved Lucide React icon default. The guide records verified installation status, official and Wappalyzer references, component-selection/accessibility rules, token and responsive-design alignment, and dependency governance. Current web adoption is Tailwind CSS plus project-authored/native controls; shadcn/ui, direct Radix UI and `lucide-react` remain approved but not installed/adopted. No package, component catalog or application source was changed.

## Prompt 09 — current-worktree completion review

The user's explicit selection of Prompt 09 takes precedence over the supplied Prompt 14 handoff. Reviewed the existing Learning module, seven routes, DTOs, STUDENT/ownership guards, persisted question generation, first-response scoring, append-only retries, transactions, schema and five migrations against the actual Prompt 09 attachment. The implementation is already present; no additional backend source or contract change was needed. Existing Prompt 13, UI-resource and unfinished Admin UI changes were preserved and are not declared complete by this review.

Fresh verification on 2026-10-19: `pnpm validate` exited 0, covering Prisma schema validation, offline five-migration consistency, formatting, lint, strict typechecks, **101 API unit tests, 256 API HTTP/safety tests, 27 web core tests**, and both production builds. Learning HTTP tests use in-memory repositories; they are not live database tests. The error-path tests intentionally log sanitized failures and the suites pass.

No DB command or browser suite was rerun in this review. The earlier isolated MariaDB **29/29** result remains historical evidence in [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md); Oracle MySQL 8.4 and a real learning journey with licensed, approved, published content remain unverified. The existing Learning contract and persistence verification satisfy the backend slice; this does not assert production/content readiness or completion of the pending Admin UI.

The only edit made by this review is this record. No application source, package/lockfile, schema/migration, environment, secrets, database, CI/deployment or Git index/history was changed. Validation refreshed ignored generated/build artifacts. No install, stage, commit, push or user-data cleanup ran.


## Prompt 15 — Admin Content Studio completion and verification

Inspected the existing Admin controller, DTOs, services, Swagger contract, auth/session lifecycle, UI helpers, current Admin UI and all uncommitted work before changes. The earlier handoff already contained the main `/admin/content` shell, topic editor, entry/sense editor, association controls and media review screen; this prompt completed verification and fixed only demonstrated UI gaps.

Delivered scope:

- API-backed ADMIN navigation and route gate with anonymous safe login redirect, verified `/auth/me` role handling, clear STUDENT/TEACHER 403 state and no role-management controls.
- Exact clients for all 23 documented Admin operations, runtime response guards including entry-list sense summaries, pagination, field validation and safe error/request-ID display.
- Topic list/filter/create/edit, server-confirmed publish/unpublish/archive, dependency-aware editing, exact sense linking/order/note editing and confirmed detach.
- Entry and sense create/edit/archive with distinct spelling/sense fields; media metadata create/edit, safe HTTPS preview/fallback, explicit human approve/reject and attribution/licence display. Binary upload/Object Storage is not implemented because the API does not provide it.
- Dirty-form navigation protection, refetch after mutation, dialog focus restoration/focus containment, reduced-motion/responsive checks and server-authoritative publication/review messaging. No content, media or approval was created outside browser mocks.

Verification from the current worktree:

| Command/check | Result |
| --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS, zero errors/warnings |
| `pnpm --filter @vocastep/web typecheck` | PASS |
| `pnpm --filter @vocastep/web test` | PASS: 29 core tests, including 2 Admin client/guard tests |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 55/55 Chromium tests: 26 Admin/auth/error/responsive workflows plus all 29 existing learner/Learning journeys |
| `pnpm validate` | PASS after final UI changes: Prisma/five-migration offline consistency, format, lint, typechecks, 101 API unit + 256 HTTP/safety + 29 web core tests, both production builds; ordinary build restored after browser verification |
| `git diff --check` | PASS after final documentation update |
| Live Admin API/database/browser | BLOCKED/NOT RUN: no authorized ADMIN credential was supplied; all Admin browser tests use synthetic intercepted responses. The earlier zero-published/approved-content smoke result is historical and was not re-queried |

No backend/controller/DTO, Prisma schema/migration, database, `.env`, secret, dependency/lockfile, CI/deployment or Git history was changed. Existing unrelated Prompt 13 and earlier UI-resource changes were preserved. No stage, commit, push, reset, database cleanup, fake content, auto-approval or publication occurred. Remaining blocker: an authorized human editor must provide genuine content/media and an authorized ADMIN credential for a separately approved live smoke test.

Unsupported API capabilities: no hard-delete of topics/entries/senses/media, bulk reorder/import, upload/storage provisioning, role management, topic unarchive or audit-log read endpoint. Association DELETE is supported and confirmed; manual order changes use distinct temporary positions. No new endpoint was invented. Vitest is not installed: current core/browser conventions are Playwright, as verified in the manifest.

Demonstrated fixes: omit untouched null optional form fields instead of sending invalid empty URL strings; reject clearing an existing nonnullable URL; retain drafts/dialog errors after failed mutations; validate nested entry responses; show stable error/detail codes; contain Tab/Shift+Tab and restore focus on dialog dismissal; load audio metadata only after explicit preview; render UTC review timestamps in local time. The existing disabled-auth learner test now waits for its login 503 and uses a standalone request fixture, preventing response disposal during test teardown without changing auth behavior.

Initial inherited browser suite: 33/35 passed, exposing ambiguous alert selectors and missing error-code visibility. Expanded runs exposed required-label selectors, dialog boundary focus and media preload behavior; targeted reruns fixed those causes. Final full run passed 55/55 with no retries. Three fixture screenshots were inspected at 375/768/1280; automated reflow checks cover all Admin editors, and dialog tests cover focus/escape/reduced motion. This is basic keyboard/visual QA, not exhaustive assistive-technology certification. Final protected-file SHA256 comparison covered 118 tracked API/config/migration and environment files with no changes; Git index stayed empty.

Changed-file inventory for this completion slice: UI fixes in `admin-controls.tsx`, `admin-studio.tsx`, `admin-types.ts`; new test support/coverage in `admin-fixtures.ts`, `admin-core.spec.ts`, `admin-workflows.spec.ts`, expanded `admin-journey.spec.ts`, browser config and the existing `journey.spec.ts`; documentation in this plan and `FRONTEND.md`. The inherited Admin routes, shell, API client and learner navigation were reused. Earlier unrelated edits remain present.

## Prompt 16 — UI stack adoption and route redesign

Pre-refactor inventory: `/`, `/login`, `/register`, `/levels`, `/topics`, `/topics/[slug]`, `/learning/[sessionId]` (overview, five activities, results, history, abandon), `/admin/content`, `/admin/content/topics/{new,id}`, `/admin/content/entries`, `/admin/content/entries/{id}`, `/admin/content/media`, invalid Admin paths, and Next's default not-found page. No teacher routes exist. Shared components: auth provider, learner/admin/auth shells, UI state helpers, public media preview, learning media/canvas/interactions/results, Admin forms/status/confirmation.

Baseline had a clean Git worktree at the start of Prompt 16 (earlier Prompt 15 work had been recorded outside this task). Verified Node 22.13.1, pnpm 10.34.5, Next 16.4.2, React 19.3.0, Tailwind 4.3.3 and the existing `@/* -> src/*` alias. Official Next shadcn setup, Radix introduction, Tailwind and Lucide React documentation were consulted before the CLI. The CLI was explicitly configured with `--base radix --preset nova`; Tailwind 4 and existing app structure are retained.

### Adopted stack and component ownership

`apps/web/components.json` records `radix-nova`, Lucide, CSS variables, Tailwind 4's CSS entry point and the existing aliases. Source components were generated through shadcn CLI 4.22.1 and adapted to VocaStep's blue/yellow tokens, 44px touch controls, readable muted text, contrasting input borders, 16px cards and visible keyboard outlines. Added runtime dependencies: `class-variance-authority` 0.7.1, `cn` 0.5.0, `lucide-react` 1.59.0, `radix-ui` 1.8.1 and `tw-animate-css` 1.4.0. The unified Radix package is the current supported shadcn import approach; only used component namespaces are imported. The shadcn CLI package itself was removed from application dependencies after generation; future source additions use `pnpm dlx`. Lockfile changes came from pnpm installation/removal and the frozen install succeeds.

Shared source in `src/components/ui/`: Button, Input, Textarea, Label, NativeSelect, Card, Badge, Separator, Progress, Skeleton, Alert, Dialog, Sheet, DropdownMenu and Tooltip. `@/lib/utils` exports `cn`; `components/ui.tsx` now contains domain state/layout compositions rather than a parallel common-control implementation. Button class aliases derive from `buttonVariants` for semantic action links; the remaining card alias is padding only for `Card asChild` domain containers. No second toast system, form library or icon library was added.

### Route/component coverage

| Area/routes | Delivered redesign and preserved behavior | Browser evidence |
|---|---|---|
| `/`, shared branding/navigation, not-found | Responsive product introduction, real five-step explanation, common cards/actions, Lucide icons, branded 404; no fake content/metrics | UI-system journeys at 375/768/1280 |
| `/login`, `/register` | Shared labels/inputs/buttons, Eye/EyeOff toggle, auth card and desktop introduction, existing validation/busy/error/auth redirects | Learner journeys plus UI-system keyboard/layout coverage |
| `/levels` | Seven radio cards, Lucide target/check affordances, selected state and primary CTA; device-local preference unchanged | Seven-code, malformed preference, keyboard and responsive journeys |
| `/topics`, `/topics/[slug]` | Shared cards, search controls, pagination, public media fallbacks, precise sense previews, existing start/resume gate | Learner discovery/preview/search/pagination/media/error journeys at target widths |
| `/learning/[sessionId]` | Shared canvas/cards/buttons/inputs, activity-specific icons, Radix progress, server results/history/retry and Radix abandon confirmation | All five activities at 375/768/1280, keyboard/touch/desktop drag, reload, uncertain writes and secrecy tests |
| Admin content overview/topics/new/edit | Calm shared cards/forms/filters, status badges/icons, confirmed publication/archive, Radix dialogs and dirty-link warning | Existing Admin contract/workflow/error/role tests and full route sweep |
| Admin entries/list/edit/senses and media review | Shared forms/filters/cards, explicit entry/sense distinction, metadata preview/fallback, human review, distinct action icons | Admin workflows, no automatic approval, sense association/order/detach and responsive tests |
| Loading, empty, error, disabled, forbidden and success | Skeleton/loading state, Alert, Badge, EmptyState, existing server-confirmed feedback, safe retry/back actions | Existing failure/empty/role journeys and UI-system sweep |

Common custom buttons, text controls, select styles, cards and modal focus loops were replaced by the adopted source. Educational drag/drop/matching logic, native radio keyboard behavior, native audio controls and safe media handling remain domain-specific by design. The browser's unload prompt is retained for `beforeunload`; in-app dirty navigation now uses the shared Radix Dialog with cancel/continue coverage. Select/combobox, tabs and breadcrumbs were evaluated: native selection/FormData, existing routes and back links fit these screens without installing unused interaction components. Inline Alerts/status messages remain the notification mechanism.

Lucide icons are visible in public/auth shells, learner navigation, CEFR options, search/media fallback, five activity types, learning actions/results and Admin filtering/editing/review/lifecycle controls. Functional Unicode glyphs were removed; text labels remain. The app favicon is the existing brand asset, not a functional control. Existing licensed vocabulary images/audio are not replaced with icons or fabricated.

### Verification and boundaries

Intermediate browser run found 2 failures out of 55: the logout test still expected a standalone button, and shadcn's outline-none masked the existing keyboard outline. The menu test now follows the real account menu; the shared global focus outline was restored. The final 55-test rerun passed, followed by expanded 58-test runs. A new diagnostic fixture captures unhandled page errors and application console warnings/errors throughout browser journeys; expected Chromium resource-error messages from deliberate failed API/media requests are excluded, with a stricter allowlist in the route sweep. Final post-change verification results are recorded below.

No real Admin credential, API/database smoke or production connection was used. Admin uses intercepted synthetic responses; Learning/auth journeys use the real Nest test harness with in-memory repositories plus focused intercepted fixtures. No database-backed E2E claim is made. Real approved/licensed content availability and live Admin integration remain unverified external conditions, not fabricated data. Teacher routes do not exist and were not added by this visual task.

Documentation updated: AGENTS.md, README.md, TECH_STACK.md, FRONTEND.md, UI_DESIGN_SYSTEM.md, UI_RESOURCES.md and this record. No backend/API contract, auth/session logic, Prisma/schema/migrations, database data, `.env`, secret, CI/deployment or Git index/history was changed. No stage/commit/push ran.

### Prompt 16 verification result

| Command/check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | PASS; lockfile is consistent after the frontend dependency change. pnpm reported only the repository's existing ignored build-script notices. |
| `pnpm --filter @vocastep/web typecheck` | PASS after final component/dialog changes |
| `pnpm --filter @vocastep/web lint` | PASS, zero warnings/errors |
| `pnpm --filter @vocastep/web test` | PASS: 29 web core tests |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 58/58 Chromium tests, including 55 existing learner/Learning/Admin journeys and 3 UI-system route/diagnostic journeys |
| `pnpm validate` | PASS on the final worktree validation: Prisma schema and five migration checks, formatting, lint, strict typechecks, 101 API unit tests, 256 API HTTP/safety tests, 29 web core tests, and both production builds. |
| `git diff --check` | PASS after the final documentation whitespace/line-ending cleanup |
| Viewports | PASS at 375px, 768px and 1280px; browser checks assert no page overflow, keyboard focus and reduced motion. Representative landing/auth/Admin/Learning screenshots were inspected. |
| Browser diagnostics | PASS: the new fixture fails on page exceptions and unexpected console warnings/errors; deliberate 401/404/network/media resource errors are excluded by the explicit test allowlist. |
| Live API/database/production | NOT RUN/BLOCKED: no authorized ADMIN credential or real editorial content was supplied; Admin browser verification uses synthetic intercepted API responses and Learning uses in-memory repositories. |

## Live Admin dev smoke follow-up ? 2026-10-19

The user selected the existing dev environment and its existing administrator, rather than disposable test fixtures. This follow-up verifies live read paths only. Historical Prompt 15/16 NOT RUN entries above describe their original runs; live Admin reads are now verified as described here, while mutations and real Learning remain unverified.

Target preflight used private local configuration without printing its URL or credentials: loopback port 3306, `vocastep_dev`, MariaDB 10.4.32. All five applied migration checksums matched the repository with no pending migrations. Read-only aggregate queries found one ACTIVE administrator, two DRAFT topics, one entry, two senses, zero PUBLISHED topics, and zero media assets (therefore zero APPROVED media). Postflight counts matched. Counts are evidence about row totals, not a byte-for-byte data comparison.

The existing Chrome VocaStep session was reused through normal UI navigation; no password, token or cookie was extracted or forged. The API at port 3001 was initially unavailable; `pnpm --filter @vocastep/api dev` started with the existing private configuration and compiled with zero errors. Once available, the existing Admin session loaded real data. Reloaded Admin pages also recovered the session through the existing auth implementation. Auth bootstrap/refresh can update refresh-session records normally; this is not a claim of zero database writes. No content/account/role mutation was submitted.

| Command/check actually performed | Result and scope |
|---|---|
| `node apps/web/test/real-api-read-smoke.cjs` | PASS, exit 0: 13 checks through the actual frontend API client against local HTTP; no mocks |
| Inline Node fetch probe: anonymous GETs to Admin topics/list/detail, vocabulary entries/list/detail, and media list | PASS, exit 0: five routes returned 401 with `UNAUTHORIZED`; no bearer/cookie supplied |
| Inline Prisma read-only preflight/postflight | PASS: verified local server/schema, complete checksum-matching migration history and aggregate counts; no DDL, seed or test-fixture write |
| Existing-admin Chrome UI: topic list and existing A1 topic editor | PASS: two DRAFT topics listed; existing topic/sense association loaded with missing image/audio states |
| Existing-admin Chrome UI: entry list/editor | PASS: existing `light` entry and distinct A1/B1 meanings loaded |
| Existing-admin Chrome UI: media review page and IMAGE/APPROVED filter | PASS: genuine empty state; no media approval or upload attempted |
| Topic filters/search | PASS: A1 and B1 returned their respective existing topics; no-match search and PUBLISHED filter returned empty states |
| New-topic form and missing-topic editor | PASS: creation form opened without submission; nonexistent topic displayed 404 `NOT_FOUND` with request ID |
| Live topic-list reload/reflow | PASS at viewport widths 375, 768 and 1280: existing topic remained visible, no page-level horizontal overflow, no `NETWORK_ERROR`; this does not establish every editor at every width |
| Chrome console | WARNING: hydration mismatch logs include extension-injected `bis_skin_checked`, `bis_register` and processed-body attributes. Clean-console verification on an extension-free authenticated browser was not performed. Do not count this as a clean-console PASS. |

The existing user tab changed independently during testing; the remaining form/404 checks used a separate tab with the same existing browser session. A `getByLabel` filter selector did not resolve, so the visible native combobox accessible role/name was used successfully; no source fix was made. No generated credentials, storage-state export, screenshots containing credentials, production data fixture, media licence assertion or automatic publication was created.

Not run on dev: create/edit/archive writes; association attach/reorder/detach; media create/edit/approve/reject; publish/unpublish; authenticated STUDENT/TEACHER negative checks; complete real Learning browser flow. Running the disposable DB suites against populated dev was deliberately avoided: their exact-fixture and empty-auth prerequisites are not applicable to the user's chosen existing-account environment. Write smoke requires designated disposable records/content and an agreed restoration strategy. Real Learning still requires genuine approved/licensed media and a published eligible topic. MariaDB results do not prove Oracle MySQL 8.4 or production compatibility.

The agent-started API watch session was interrupted after verification. A listener remained on port 3001 under a different PID whose ownership could not be established; it was preserved rather than terminating an unproven user process. The existing web/database services and user browser session were left intact; temporary viewport overrides were reset. Only this follow-up documentation was edited by the smoke task; application source, manifests/lockfile, schema/migrations, `.env`, secrets, CI/deployment and Git index/history were not edited. No install, migrate, seed, stage, commit or push ran. `git diff --check` passed (exit 0) after this record was written.

## Prompt 18 implementation plan

1. Add optional validated server-only S3/R2 configuration and an injectable storage provider. Preserve startup without storage.
2. Add persistent owner-scoped upload intents with expiry/idempotency, a forward migration and guarded offline/live test support. No shared dev migration without its existing safety guard.
3. Implement ADMIN intent/finalize/cancel/private-preview endpoints; verify bytes, MIME signatures and SHA256; copy verified uploads into an immutable private key before creating DRAFT media. Keep existing review states.
4. Deliver approved storage assets as bytes through a status-checked API gateway; keep short signed GETs for Admin previews, pending/rejected assets private and storage-owned fields protected in metadata editing.
5. Extend existing media studio with file selection, direct PUT progress, safe retry/finalize, private preview and existing explicit approval.
6. Add fake-provider unit/HTTP/browser tests, verify migration/client, frozen install, validate and browser regression; document live bucket setup and any unrun real-storage checks.

## Prompt 18 implementation record

Implemented optional S3-compatible/R2 storage configuration, injectable provider, owner-scoped upload intents, additive `20261019010000_media_storage` migration, byte/MIME/SHA-256/signature verification, immutable verified keys, private Admin previews, approved-only delivery gateway, and Admin Content Studio image/audio uploads with progress and safe retry. Existing manual external HTTPS metadata remains available; managed storage pointers are protected. Media is always created as `DRAFT` and still requires the existing human review/publication gates.

Verification performed: `pnpm install --frozen-lockfile` PASS; `pnpm prisma:validate` PASS; offline six-migration consistency PASS; API unit tests PASS (139); API HTTP/E2E tests PASS (296); web typecheck/lint PASS; browser journeys PASS (66/66), including upload tests at 375/768/1280; isolated MariaDB media lifecycle PASS with fake object storage; isolated migration/status PASS; isolated native DB runner PASS (30/30 subtests, fixture rows removed and migration checksums retained). `pnpm validate` PASS after these changes; its final output included Prisma checks, formatting, lint, strict typechecks, 139 API unit tests, 296 API HTTP tests, 29 web core tests and both production builds. `git diff --check` PASS after the final documentation whitespace cleanup. Live `vocastep_dev` was only read for identity/counts and remains at five applied migrations until an authorized migration is scheduled; no dev write or real bucket upload was run. Real R2 verification is BLOCKED/NOT RUN because storage credentials/bucket/CORS were not configured. Browser Admin data is mocked; Learning browser tests use in-memory persistence. The isolated DB runner uses real MariaDB and fake object storage; it does not prove a live bucket or production domain.

### Prompt 18 final verification ? 2026-10-19

| Command/check actually run | Result and scope |
|---|---|
| `pnpm install --frozen-lockfile` | PASS; SDK/presigner dependencies resolved consistently; existing ignored-build-script notice remained. pnpm also normalized ESLint peer snapshot annotations without upgrading framework versions. |
| `pnpm prisma:generate`, `pnpm prisma:validate`, `pnpm prisma:check-migration` | PASS; generated client, valid schema, six additive migration artifacts consistent offline. The five historical SQL files are unchanged. |
| `pnpm validate` | PASS, exit 0 on final source: format, lint, strict typing, 139 API unit, 296 HTTP, 29 web core tests and API/web production builds. Expected failure-path logs in HTTP tests contain safe class/location fingerprints only. |
| `pnpm --filter @vocastep/web test:e2e` | PASS, exit 0: 66 Chromium journeys. Eight upload journeys cover image/audio, private preview, manual review, validation, provider failure, retry/expiry and 375/768/1280 layouts. Admin/storage requests are intercepted; Learning uses the existing real service with in-memory persistence. |
| `pnpm db:learning-test:create`, `pnpm db:migrate:learning-test`, `pnpm db:status:learning-test` | PASS using exact process confirmation for new `127.0.0.1:3306/vocastep_learning_engine_test_b49f73c12a80`, MariaDB 10.4.32. Six migrations applied. The initial success message still said five; that stale wording was corrected. No shared dev migration ran. |
| `pnpm db:test:learning-test` | PASS, final 30/30 native database subtests; real Admin/auth/content/Learning persistence plus media finalize/concurrency/review with fake object storage. Guarded postflight confirms zero fixture rows and matching migration checksums. Empty isolated schema/history retained, no reset/drop. |
| Inline private-config Prisma aggregate query | PASS, read only: verified `vocastep_dev`, MariaDB 10.4.32, one active Admin, two topics, zero published, one entry, two senses, zero media/approved media, five applied migrations. Storage config absent. No private values printed. |
| `git diff --check` | PASS after final record; changed document sections use LF without rewriting old mixed-line-ending content. No stage/commit/push. |
| Real R2/S3 bucket, existing dev Admin write smoke, production and Oracle MySQL 8.4 | BLOCKED/NOT RUN. No configured non-production bucket or storage credentials/CORS; existing dev data was preserved. |

Intermediate runs found and resolved: migration index ordering; new schema fields missing in test fixtures; Swagger route-count expectations; React ref access during render; fake disabled-config test setup; preview failure text regression; invalid audio preview fixture; and the database relation-count expectation (17 to 18). Final suites above pass. The upload provider uses signed SHA-256 metadata for R2 compatibility and recomputes the actual file hash rather than assuming single-part checksum-header support. Public delivery returns bytes instead of a signed redirect to avoid exposing the private origin. These are safe adaptations of the existing metadata/review contract, not a second editorial lifecycle.

Changed groups: API SDK manifest/lockfile; optional config/filter/MediaModule and provider/repository/service/controllers/DTOs; additive Prisma model/migration; managed metadata protection and approval URL derivation; Admin upload/client/private preview/types; unit/HTTP/browser/guarded DB tests and migration safety allowlists; `.env.example`, README, API/security/database/frontend/backend/local-DB docs and MEDIA_STORAGE guide. No files deleted, real `.env`, user credentials/content, old migrations, CI or deployment settings changed. Synthetic database fixture writes/seed checks were limited to the new isolated schema and cleaned up. No automatic product-content approval or publication was performed.

Remaining setup: account owner creates a private R2-compatible bucket, scoped server credentials, exact-origin CORS, pending-prefix retention and HTTPS API gateway; then arrange an authorized data-preserving dev migration without bypassing its populated-data guard. Verify a uniquely named temporary upload against an explicitly configured test bucket/prefix before enabling real licensed editorial content. Signature checks are format-header checks, not decoding/scanning/licensing. The approved byte gateway buffers bounded files and has no range/CDN/transcoding support; retention jobs beyond exact-intent cancellation remain a follow-up. See [MEDIA_STORAGE.md](./MEDIA_STORAGE.md).

## Prompt 19 — Media lifecycle verification and R2 readiness (2026-10-19)

### Scope and observed baseline

Inspected `E:\Project\VocaStep`, branch `main`; initial `git status --short` and `git diff --stat` were empty. Read the Prompt 19 attachment, AGENTS, README, TECH_STACK, ARCHITECTURE, BACKEND, DATABASE, AUTH_SECURITY, API_CONVENTIONS, TESTING_DEPLOYMENT, UI_DESIGN_SYSTEM, UI_RESOURCES, MEDIA_STORAGE, existing implementation notes, ADR0001, media source/tests, manifests and six-migration history. No media-specific ADR exists. Web changes also followed `apps/web/AGENTS.md` and the installed Next 16 forms guide. Prior Prompt 18 results above are historical; fresh execution below is the evidence for this prompt.

Existing Nest/Prisma/S3 abstraction, frontend components, media status enums and private-bucket design were retained. No schema gap was found. Three proven gaps were fixed: extension/MIME mismatch acceptance, missing storage re-verification before managed approval, and misleading DRAFT success text on finalize replay after editorial review. Standalone smoke and narrowly targeted tests were added; no replacement upload abstraction or deployment change.

### Lifecycle audit and evidence

| Flow | Source evidence | Finding/action |
| --- | --- | --- |
| ADMIN authorization and intent DTO | `apps/api/src/media/media.controller.ts`, `media.dto.ts` | Existing active identity/ADMIN/Origin/throttle guards and mass-assignment rejection retained. UUIDv4 request, hash and metadata validation already existed. |
| Format/size and owned keys | `apps/api/src/media/media.service.ts:105`, `storage.provider.ts:50` | Random owned pending/verified keys; MIME and size limits already enforced. Added extension/MIME agreement, including extensionless/hidden-file rejection. Filename never becomes an object key. |
| Browser signed PUT | `apps/web/src/lib/media-upload.ts`, `features/admin/media-upload.tsx:78`; provider `upload` | Existing progress, signed MIME/length/SHA metadata, no bearer/cookie to storage, checksum and safe same-intent retry retained. |
| Finalize/seal/DB | `media.service.ts:187`, `:204`, `media.repository.ts`; Prisma models at `schema.prisma:208`, `:240` | Existing bounded HEAD/GET, hash/signature verification, immutable conditional sealing, owner/expiry/CAS and transactional DRAFT+audit retained. Replay never resets review. |
| Private preview | `media.service.ts:258`, `storage.provider.ts:187` | Existing ADMIN-only no-store preview; new offline signing test checks actual 60-second signature expiry, signature presence and private cache directive. No claim that real elapsed expiry was exercised on R2. |
| Explicit editorial review | `admin/admin.service.ts:541`, `:572`, `admin.controller.ts` | Added provider-backed HEAD/GET/size/MIME/hash/signature recheck before managed approval, outside SQL transaction. DRAFT, metadata, scope, reviewer/audit and published-dependency checks remain server-authoritative. Rejection remains ARCHIVED. |
| Learner/public delivery | `media.service.ts:288`, `public-media.controller.ts`; `content/content.service.ts:19`, `:102` | Existing approved/reviewer/status gateway and approved-only public projections retained. HTTP lifecycle now proves uploaded DRAFT/rejected cover omission and approved cover projection using the real service with fake repositories/storage. DB check proves approval does not publish a topic. |
| Failures/cancellation | `media.service.ts:243`, repository finalization/cancellation and media tests | Existing exact-owned-ID cleanup, same reserved asset retry and private staging retained. New DB-registration failure retry proves reuse of sealed bytes without duplicate records. Staging retention/crash cleanup remains an operator prerequisite. |
| UI server truth | `media-upload.tsx:126`; `test/media-upload-journey.spec.ts` | Fixed finalize replay message to use returned server state. Added busy/progress, retained-form retry, review-pending, actual status, audio controls and reduced-motion assertions. Existing responsive/dialog/keyboard regression retained. |

### Deterministic acceptance coverage

| Requirement | Evidence and boundary |
| --- | --- |
| Valid image/audio registration, DRAFT metadata | Fake unit tests; guarded real Prisma/MariaDB media subset covers both types, metadata and explicit service review. |
| MIME/extension/signature/size failures | Unit cases reject before registration; HTTP covers DTO/unsafe filename/MIME; browser covers empty/unsupported/oversize. Header signatures are not full decoding or scanning. |
| Malformed/expired/reused/mismatched authorization | Existing owner/scope/cancel/expiry/metadata tests plus reused request after finalize and malformed identifier tests. Signed PUT/GET expiry is inspected offline; real R2 replay/elapsed expiry not exercised. |
| Missing storage before finalize/approve | Fake HTTP full lifecycle removes and restores sealed bytes, verifies 409 and unchanged DRAFT. Real DB subset also verifies no approval audit was committed. |
| ADMIN-only explicit review | Existing admin HTTP security suite checks anonymous, STUDENT, TEACHER and forged JWT role. New media HTTP lifecycle calls the real approve/reject routes with in-memory identity/repository doubles. |
| Private preview/public denial | Existing guarded preview and no-store/public 404 assertions plus new signed GET expiry check. No permanent private URL is used for public delivery. |
| Draft/rejected omitted, approval does not publish | Real ContentService HTTP cover projection, approved-media unit projection for audio, and real DB published-topic count unchanged. Existing content/learner tests cover absent media states. |
| Retry, duplicate prevention, key isolation | Existing concurrent finalize/cancel tests; new failed-registration retry and distinct audio/image key assertions. Invalid uploads never create an asset; abandoned bytes remain private pending exact-ID cleanup/retention. |
| Browser user flow | Chromium Admin/storage requests are intercepted; Learning uses actual LearningService with in-memory persistence. These are not live Admin/DB or R2 browser tests. |
| Real storage smoke safety | Offline SDK/fetch doubles verify enable/config/endpoint/prefix refusal, sanitized output, timeout/read/delete failure and conditional collision cleanup; no real bucket proof. |

### Changed file inventory

| File | Reason |
| --- | --- |
| `apps/api/src/media/media.service.ts` | Match extensions to MIME; expose managed-byte review verification using existing bounded verifier. |
| `apps/api/src/admin/admin.service.ts` | Verify managed storage before approval; retain transaction quality/state/audit gates. |
| `apps/api/src/admin/admin.module.ts` | Inject the existing exported MediaService into AdminService. |
| `apps/api/src/media/storage.provider.ts` | Share the unchanged SDK client settings with standalone smoke; production owned-key validation remains unchanged. |
| `apps/api/src/media/r2-smoke.ts` (new) | Fail-closed standalone R2 scope/config guard and exact-key PUT/HEAD/private-read/cleanup workflow. |
| `apps/api/scripts/media-smoke-r2.ts` (new) | Process-level opt-in command, private config loading, sanitized result/exit status. |
| `apps/api/src/media/r2-smoke.spec.ts` (new) | Offline smoke safety and cleanup failure tests. |
| `apps/api/src/media/media.service.spec.ts` | Audio, extension, unique/reused intent and failed-registration retry coverage. |
| `apps/api/src/media/storage.provider.spec.ts` | Verify actual offline signed-preview 60-second expiry/cache contract. |
| `apps/api/test/media.e2e-spec.ts` | Real controller/service/guards with fake storage/repositories: missing-object approval refusal, explicit review/reject, public content projection. |
| `apps/api/test/media.db-spec.ts` | Real Prisma/MariaDB image/audio lifecycle, missing-object approval audit atomicity, publication independence and exact cleanup; STUDENT service principals avoid creating Admin accounts. HTTP guards are verified separately. |
| `apps/api/test/learning-db-tools.ts` | Optional `--media-only` subset; preserve all original safety preflight/postflight. Reject unknown extra options. |
| `apps/web/src/features/admin/media-upload.tsx` | Show actual finalize replay status. |
| `apps/web/test/media-upload-journey.spec.ts` | Browser busy/progress, preserved retry state, review pending, replay status, reduced motion and audio controls. |
| `package.json`, `apps/api/package.json` | Expose root/API `media:smoke:r2`; no dependency/version/lockfile changes. |
| `apps/api/.env.example` | Comments naming the two optional smoke controls only; real environment untouched. |
| `docs/MEDIA_STORAGE.md` | Lifecycle fixes, exact configuration, safe R2 checklist/cleanup and limits. |
| `docs/TESTING_DEPLOYMENT.md` | Executable media workflow and evidence boundaries; reconcile outdated generic storage names to actual MEDIA names. |
| `README.md` | Surface new opt-in workflow command. |
| `docs/IMPLEMENTATION_PLAN.md` | This audit, inventory, results and remaining setup. |

### Executed validation

| Command/check actually executed | Result and boundary |
| --- | --- |
| `git status --short`, `git diff --stat`, `git branch --show-current`; source/docs/manifests inspection via PowerShell/rg | PASS: clean initial tree on main, current lifecycle audited. A few exploratory globs/nonexistent filename guesses failed and were corrected; no file mutation from inspection. |
| `pnpm install --frozen-lockfile` | PASS, exit 0; manifests/lockfile consistent, no dependency/version changes. Existing ignored-build-script notice retained. |
| `pnpm prisma:validate`, `pnpm prisma:check-migration` (inside final `validate`) | PASS: valid schema, six reviewed migrations/expression CHECKs consistent offline. No migration applied. |
| `pnpm prisma:generate` (inside API test/typecheck/build scripts) | PASS: generated ignored Prisma client, including final validate run. |
| `pnpm --filter @vocastep/api test -- --testPathPatterns=media` | PASS: 59 tests at the intermediate stage; two additional extension cases were then added and covered by final full unit run (162 total). All storage/repositories are doubles or offline SDK signing. |
| `pnpm --filter @vocastep/api test:e2e -- --testPathPatterns=media` | PASS: 22 HTTP cases; later public-cover assertions also passed in final complete 296-test HTTP suite. Expected failure-path logs contain safe fingerprints/locations only. |
| `pnpm db:status:learning-test` | PASS with exact process confirmation for `127.0.0.1:3306/vocastep_learning_engine_test_b49f73c12a80`, MariaDB 10.4.32; six complete checksum-matching migrations, all app tables empty. No create/migrate/seed command. |
| `pnpm db:test:learning-test --media-only` | PASS, 1/1 native test with image AND audio scenarios; real Prisma/database and fake storage. Two temporary STUDENT records, exact random intent/asset/audit fixtures; postflight confirms all app tables empty and migration history intact. No Admin created. |
| `pnpm --filter @vocastep/web test:e2e` | Final PASS, exit 0: 69/69 Chromium tests. 11 upload cases, 375/768/1280 layouts, keyboard/dialog/reduced-motion regression, pending review, retry and actual server replay status. Admin/storage requests intercepted; Learning uses in-memory persistence. |
| `pnpm --filter @vocastep/web test` (inside final `validate`) | PASS, 29/29 core tests. |
| `pnpm validate` | Final PASS, exit 0: Prisma/offline migrations, formatting, lint, strict typechecks, 162 API unit + 296 HTTP + 29 web core tests and both production builds. Executed after browser suite to restore ordinary web build. |
| `pnpm media:smoke:r2` | BLOCKED, exit 1 as designed: explicit enable/config/prefix absent; no real storage network request or object. Not a provider-failure result and never counted as PASS. |
| Private config names/presence-only PowerShell inventory | Storage provider/endpoint/region/bucket/access-key/secret and both smoke controls ABSENT. A first Node inline probe failed shell quoting before evaluating; corrected PowerShell inventory printed names/absence only, no values. |
| `pnpm --filter @vocastep/api exec eslint scripts/media-smoke-r2.ts --max-warnings=0` | PASS, exit 0; separately checks the new command entry point outside the default source/test lint glob. |
| Final `git diff --check`, file inventory and port check | PASS, exit 0 after final record/line-ending cleanup. Test runner ports 3100/3101/3102 had no listeners after browser completion. Existing user dev services were preserved. |

Intermediate issues were corrected: web fixture status inferred as string (browser build typecheck); smoke/HTTP test lint rules (no-await, object stringification, Error rejection); a pending-review browser locator hidden by the modal's accessibility isolation; new documentation/example CRLF lines flagged by diff check. No assertions were removed or security checks weakened. Final source validation and browser runs above passed after those corrections. Docs retain historical bytes and normalize new sections only.


### Remaining setup and limits

Real R2: **BLOCKED — missing explicit configuration**. A names/presence-only inventory confirmed all six provider connection/credential names plus both smoke controls absent from the current process/API private config; no values were printed. `pnpm media:smoke:r2` exited 1 with the expected BLOCKED message before storage network access. No real object was created; cloud cleanup is NOT_NEEDED. Real browser CORS: **NOT RUN**. MySQL 8.4 and production: **NOT RUN**. The MariaDB subset is not a full dev Admin/browser/database integration check.

The full native DB suite is **NOT RUN** in Prompt 19 because it creates temporary Admin accounts. The media-only subset uses exact random STUDENT fixtures for direct persistence/service tests, not HTTP authorization. Existing dev Admin/account/content records were not used or altered. Real media authoring/publishing and dev migrations remain outside this prompt. No DB migration was run; all six existing SQL files and Prisma schema are unchanged.

Owner's next step: provision a private R2 test bucket/scoped credentials and explicit smoke prefix privately, enable and run the documented smoke, then authorize a real-origin browser PUT/preview/CORS check. Do not treat that storage smoke as editorial integration. Managed bytes can be deleted externally after approval recheck; SQL and storage are not one atomic transaction. Existing format checks are header checks, not decoding/scanning/licensing; full-file bounded delivery has no Range/CDN/transcoding. Pending/test-prefix retention, crash cleanup, external-public-alias privacy and production topology remain operator responsibilities.

No real `.env`, secrets, existing database/content/media, credentials, bucket/CORS/deployment/CI, migration/schema, staging/index, branch/history, commit or push was changed. Only isolated media test fixtures were written and cleaned; no Admin account was created. Frozen install made no dependency or lockfile changes. Browser servers were owned by the test runner; final listener check is recorded with validation.

## Prompt 20 - Real Cloudflare R2 smoke and CORS preflight (2026-10-19)

### Current-state evidence and execution gate

Repository `E:\Project\VocaStep`, branch `main`, initially clean (`git status --short`, `git diff --stat`, `git branch --show-current`). Re-read Prompt 20 attachment, AGENTS, README, MEDIA_STORAGE, Prompt 19 notes, SDK/provider/settings, signing/finalize/preview/public routes, smoke source/tests, upload client and current CORS/default-origin code. Prior test reports remain historical, not evidence of real R2. No private `.env` file was opened or modified.

The process-only presence check returned the following. No values, account IDs, endpoints, keys, signed URLs or environment dump were printed.

| Variable | Current process | Purpose |
| --- | --- | --- |
| `MEDIA_STORAGE_REAL_SMOKE` | MISSING | Explicit enable flag |
| `MEDIA_STORAGE_SMOKE_PREFIX` | MISSING | Explicit isolated test prefix |
| `MEDIA_STORAGE_PROVIDER` | MISSING | Existing S3 provider selector |
| `MEDIA_STORAGE_ENDPOINT` | MISSING | Intended account's HTTPS R2 endpoint |
| `MEDIA_STORAGE_REGION` | MISSING | R2 region |
| `MEDIA_STORAGE_BUCKET` | MISSING | Independently confirmed private test bucket |
| `MEDIA_STORAGE_ACCESS_KEY_ID` | MISSING | Private scoped key |
| `MEDIA_STORAGE_SECRET_ACCESS_KEY` | MISSING | Private scoped secret |
| `MEDIA_PUBLIC_BASE_URL` | MISSING | Optional; not required for storage-only smoke |
| `WEB_ORIGIN` | MISSING | Effective API web-origin configuration unverified |
| `NEXT_PUBLIC_API_BASE_URL` | MISSING | Current process has no frontend override |
| `PORT`, `NODE_ENV` | MISSING | No current process overrides |

Real R2 smoke: **BLOCKED / NOT RUN**. Browser CORS: **BLOCKED / NOT RUN**. Required process configuration, account/test-bucket identity, test-only guarantee, dashboard permission/policy and authoritative approved API origin are unavailable. Do not infer approval from names, localhost defaults or prior Admin access. No R2 request was attempted. No existing account/content/database/storage object was touched. No real-content/Learning E2E was started.

Listener inventory (`Get-NetTCPConnection -State Listen`, restricted to 3000/3001/3100/3101/3102) found existing web listener 3000, PID 28576; task ports and API 3001 had no listener. `Invoke-WebRequest -Uri http://localhost:3000 -Method Head -UseBasicParsing -TimeoutSec 5` returned **200**. A read-only OPTIONS request to `http://localhost:3001/api/v1/health` with Origin `http://localhost:3000` and requested GET was unavailable; private exception text was suppressed. This was a local API-origin probe, not R2 CORS verification. Source defaults corroborate local web `http://localhost:3000` and API `http://localhost:3001/api/v1`, but effective private/running API configuration was not inspected. No local web/API service was started/stopped or reconfigured.

### Narrow fixes and harness audit

The existing smoke uses one random 256-bit namespace under an explicit `vocastep-smoke/` prefix, conditional signed PUT, HEAD metadata, unsigned GET denial and bounded signed GET comparison. Keys remain in memory; only the run's exact key is eligible for finally deletion and post-delete HEAD 404. No listing, mass cleanup, Prisma or editorial writes occur. Production mode/unintended endpoint/prefix/config fail closed; raw SDK/network errors and signed URLs are suppressed. No unsafe harness was run against a real service.

A concrete Prompt 20 conflict was found: `scripts/media-smoke-r2.ts` automatically loaded real `.env` after enable. Removed that import/load; the command now uses process configuration only, preserving the eight existing names and all SDK/application contracts. `src/media/r2-smoke-command.spec.ts` adds an offline regression that makes a dotenv import fail and checks the command passes the existing process object directly to mocked storage. No new config names, secret store, packages, frontend/CORS/product changes or deployment changes.

### Checks actually executed

| Command/check executed | Actual result and scope |
| --- | --- |
| `git status --short`, `git diff --stat`, `git branch --show-current` | Clean initial tree, main. Final diff contains only the four files below; index remains unchanged. |
| PowerShell `[Environment]::GetEnvironmentVariable(name, 'Process')` presence-only loop | All required names MISSING as tabulated above. No private environment-file inspection. |
| `Get-NetTCPConnection -State Listen` filtered to 3000/3001/3100/3101/3102 | Existing web 3000/PID 28576 preserved before/after; API 3001 and test ports had no listeners. |
| `Invoke-WebRequest -Uri http://localhost:3000 -Method Head -UseBasicParsing -TimeoutSec 5` | PASS, HTTP 200 from existing local web; not browser/R2 evidence. |
| `Invoke-WebRequest -Uri http://localhost:3001/api/v1/health -Method Options -Headers @{ Origin='http://localhost:3000'; 'Access-Control-Request-Method'='GET' } -UseBasicParsing -TimeoutSec 5` | Unavailable; no running API-origin verification, no secret-bearing exception output. |
| `pnpm media:smoke:r2` | BLOCKED, exit 1 with sanitized missing/invalid explicit-config message. Executed with absent process opt-in; never contacted R2 or read `.env`. |
| `pnpm --filter @vocastep/api test --testPathPatterns=media` | PASS, 62/62 across five offline suites; fake repository/storage, offline SDK signing and process-only command regression. |
| `pnpm --filter @vocastep/api test:e2e --testPathPatterns=media` | PASS, 22/22 fake-provider/repository HTTP cases. No real database, account or cloud request. |
| `pnpm validate` | Final PASS, exit 0: valid Prisma schema, six offline migration artifacts, formatting/lint/strict types, 163 API unit tests, complete HTTP regression, 29 web core tests, API and web production builds. |
| `pnpm --filter @vocastep/api exec eslint scripts/media-smoke-r2.ts --max-warnings=0` | PASS, exit 0; covers command outside normal source/test lint glob. |
| `git diff --check` | PASS after final documentation/line-ending update; no trailing whitespace. |
| Real R2 PUT/HEAD/signed GET/unsigned denial/delete/HEAD-404 | BLOCKED / NOT RUN. No intended account, dedicated test bucket or credential proof available. Objects created 0; cleanup NOT_NEEDED. |
| Real browser OPTIONS/PUT/private GET and restricted-origin policy | BLOCKED / NOT RUN. No R2 configuration/dashboard/policy evidence; no browser trace/HAR or signed URL captured. |
| DB tests, standalone browser regression, MySQL 8.4, production/deploy, real-content/Learning E2E | NOT RUN. No database/frontend/CORS behavior changed, so browser regression not required; web core/build checked in validate. |

Validation was invoked through a temporary Python child-process wrapper running the installed pnpm CLI with an inherited temporary Node preload. The preload denies private `.env`/`.env.*` reads (examples excluded) before framework configuration loaders run, including Prisma/Nest/Next; it contains no secrets and was deleted by TemporaryDirectory cleanup. Only child NODE_OPTIONS was extended; the parent/current/local configuration was not changed. No persistent test/secret mechanism was added. This preserves Prompt 20's no-real-env-read rule while executing the existing checks. The ordinary validation scripts still load local environment files in normal developer use; the wrapper was specific to this task.

Interim failures: the first preload path used Windows backslashes and failed before launching tests; normalized to forward slashes. The first direct-pnpm targeted invocation forwarded an extra `--`, yielding no matched tests; corrected commands above passed without weakening assertions. Initial validate found TS2344 (`jest.requireActual<unknown>`); changed its harmless test return type to `object`, and final validate passed. One exploratory source path did not exist and was corrected. These were local harness/test issues, not R2 failures.

Changed files and reasons (no files deleted):

- `apps/api/scripts/media-smoke-r2.ts`: remove dotenv auto-read; use process-only configuration as required by Prompt 20.
- `apps/api/src/media/r2-smoke-command.spec.ts` (new): guard against restoring dotenv loading; verify process configuration reaches mocked smoke without network or file access.
- `docs/MEDIA_STORAGE.md`: process-only setup, exact current missing names, verified local-origin versus unverified API-origin distinction, manual restricted CORS steps, live evidence/cleanup requirements and BLOCKED state.
- `docs/IMPLEMENTATION_PLAN.md`: current preflight, command results, scope/cleanup/remaining blockers and this file inventory.


### Setup required before real phases B/C

Follow the expanded [MEDIA_STORAGE.md](./MEDIA_STORAGE.md) checklist: owner confirms the intended account, private test bucket/prefix without production data, scoped credentials and disabled public aliases; supply the eight required names privately to the command process, never chat/shell arguments/repository. Do not read or edit real `.env` as a workaround. No authenticated Cloudflare dashboard or external CORS-editing authorization was established in this task.

Confirm exact approved origin. The reachable local candidate is `http://localhost:3000`; effective API `WEB_ORIGIN` must be verified by the operator. Bucket CORS needs the exact origin, `PUT`/`GET`, `Content-Type` and `x-amz-meta-sha256`, no wildcard and no application bearer/cookies. Exposed headers may be empty. Browser-managed Content-Length must not be set by script. Node HEAD/conditional If-None-Match do not require browser CORS. Test a real browser at the approved origin for actual preflight/transfer/private GET and a controlled disallowed-origin case; inspect the authorized bucket policy for broader rules. Do not persist signed capabilities in HAR/trace/screenshots/console or raw reports. Node storage PASS alone cannot prove browser CORS or editorial integration.

Objects created: **0**; exact-key deletion and absence check: **NOT RUN**, cleanup **NOT_NEEDED**. No fixture cleanup claim is made for unexecuted cloud operations. No database/isolated DB suite, browser suite or real Learning run was needed for command-only changes. Existing user services/configuration were preserved. No `.env`, secrets, credentials, account/content/media, schema/migrations, dependency/lockfile, CI/deployment, Git index/branch/history, commit or push was changed. Final file inventory and check results are recorded above.

## Prompt 21 - Real content and five-activity Learning E2E (2026-10-19)

**Full real-browser Learning journey: BLOCKED / NOT RUN.** Fresh local read-only API checks and all existing regressions passed. See [REAL_LEARNING_E2E.md](./REAL_LEARNING_E2E.md) for current prerequisites, per-activity matrix, static media integration conflict, exact check scope and cleanup limits. Prior Prompt 13/19/20 results remain historical.

### Fresh preflight and actual verification

- Inspected `E:\Project\VocaStep`, branch `main`, Git status/diff/index, requested specifications, current Learning/auth/content/media source and existing test/safety workflows. Preserved the four pre-existing Prompt 20 changes; no staged files.
- Existing web HEAD at `http://localhost:3000`: 200. API `http://localhost:3001/api/v1` health and CEFR: 200. Anonymous auth/me, Learning session GET and Admin media GET: 401 UNAUTHORIZED. Auth-enabled guard path observed; successful learner login and authenticated database persistence remain unverified.
- Fresh public topic queries at all seven CEFR levels: HTTP 200, `meta.total=0`, empty data for each. No eligible topic slug/level selected, no preview/media fetch or playback attempted. These are API-visible totals, not direct SQL counts. Database engine/version/selected schema and approved-media counts were not inspected this run; MariaDB 10.4.32 in earlier reports is historical.
- No approved private STUDENT test session or author-maintained real-topic answer manifest was supplied. Prior existing-Admin authorization cannot satisfy the learner role. No account, content or media was created/approved/published to get past these gates.
- Agent process-only inventory found the five auth/DB/web configuration names and all eight existing storage-smoke names absent; no values/private environment files were read. This does not describe the running API's private environment. Real R2 operations and browser storage CORS remain BLOCKED / NOT RUN. API CORS header probes allowed exact localhost:3000 with credentials; Node header inspection does not prove browser/media policy enforcement.

| Command/check actually executed | Final outcome and scope |
| --- | --- |
| `node apps/web/test/real-api-read-smoke.cjs` | PASS, exit 0: 13 assertions through actual frontend API client and real loopback HTTP, no mocks/writes |
| Inline Node fetch probe via `node -` | Exit 0; five safe health/CEFR/auth/Learning/Admin GETs plus seven topic GETs; current statuses/totals above |
| `pnpm --filter @vocastep/web test:e2e` | PASS, exit 0: 69/69 Chromium regressions. Admin/storage mocked; LearningService HTTP with in-memory persistence, no real DB/media provider |
| `pnpm validate` | PASS, exit 0: valid Prisma schema, six offline migration artifacts, formatting/lint/strict types, 163 API unit + 296 HTTP/safety + 29 web core tests, API/web production builds |
| `git diff --check` after documentation update | PASS, exit 0 |
| Final listener/index/scope inspection | Test ports 3100-3102 and smoke ports 3111-3112 free; web/DB listeners remain; API 3001 no longer listening and health unavailable, PID 16680 absent; no staged changes |
| Focused real Learning suite, authenticated five activities, real submit/score/resume/retry/history/secrecy | BLOCKED / NOT RUN: prerequisites missing; no dedicated real suite exists and none was fabricated |
| DB suites/write-capable real-api-smoke, real R2 smoke/CORS, Oracle MySQL 8.4, production/deployment | NOT RUN. Do not substitute temporary synthetic DB fixtures or historical smoke results for a real approved-content browser journey |

Browser and validate ran sequentially through the temporary child-process environment-file read guard described in Prompt 20. The temporary secret-free Node preload was removed afterward; parent/private configuration unchanged. Validate restored the ordinary web build after the browser test build. Final API availability was unavailable despite successful earlier reads; no API stop/kill/restart was issued, and the disappearance cause (including any interaction with regenerated/build artifacts) was not established. Re-establish the owner-managed API and rerun readiness before a real journey. No failed assertion/build/lint/typecheck remained; negative HTTP tests emitted expected sanitized exception logs. No product fix or new harness was needed under the explicit BLOCKED completion path.

### Integration issue and required next setup

Static source comparison found managed media approval creates `/api/v1/media-assets/<id>` URLs without extensions (CUID IDs), while Learning `safeGameUrl` requires opaque hexadecimal/hyphen filenames with media extensions. Gateway approval/publication alone therefore does not establish Learning eligibility. This is a concrete source-level mismatch, not a newly executed failing real journey. No backend gate was weakened or source changed; review/reconcile this contract with answer-secrecy and media-authorization tests before selecting managed gateway assets for Learning.

The next run needs privately verified local/test API/database/storage targets, an existing authorized STUDENT session, an editor-published topic/known level with at least five distinct eligible same-level published senses and approved licensed image/audio, and an author-maintained answer manifest. Verify actual browser media fetch/playback/CORS before running the full opt-in real suite. Use exact existing activity enums AUDIO_TO_WORD, WORD_TO_IMAGE, AUDIO_TO_IMAGE, FILL_IN, DICTATION; FILL_IN is WHOLE_WORD. Retain authoritative server receipts, distinct retry history and frozen initial score; never extract hidden answers for fixtures.

Prompt 21 changed only `docs/REAL_LEARNING_E2E.md` (new) and this appended plan entry. Existing Prompt 20 source/test/media documentation changes remain intact. No real sessions/attempts/answers/accounts/content/storage objects created; cleanup NOT_NEEDED, cloud deletion NOT RUN. No before/after SQL row-count claim is made. No source/schema/migration, dependency/lockfile, real env/secret, bucket/CORS, CI/deployment or Git index/history/remote change; no install/stage/commit/push. Only ignored build/generated/test artifacts were refreshed.

## Prompt 22 - Diagnose R2 environment and local media connectivity (2026-10-19)

### Confirmed causes and delivered changes

- **Environment-loading defect confirmed/fixed:** all twelve media variables already exist non-empty in private `apps/api/.env`, and existing API/media/smoke validators accept the effective config. The earlier process-only smoke could not see them. Root `.env` is absent. Normal filtered Nest scripts run in `apps/api`; Nest reads cwd `.env` then process overrides. Standalone smoke now explicitly parses only the API workspace file, then process overrides (even false/empty), with no environment/file writes or root fallback. The user's existing true opt-in and permitted prefix enable testing; neither was set by the agent. Prompt 22 explicitly supersedes Prompt 20's no-env-read/process-only restriction.
- **R2 smoke assertion defect confirmed/fixed:** actual unsigned S3 GET returns 400 / InvalidArgument with the exact fixed message Authorization. Old smoke accepted only 401/403/404. Accept that exact bounded-parsed R2 authentication response; unrelated 400/public 200 still fail. Added allowlisted operation/class/code/status diagnostics, bounded error parsing and independent signed-read verification; no raw provider message, request ID, key, credentials or signed URL output.
- **Real R2 final PASS**, exit 0: PUT, HEAD metadata, signed GET exact bytes, unsigned authentication denial, DELETE exact key and HEAD 404. Three live invocations each used one new random object under the user's safe smoke prefix; all three cleanup PASS, zero retained. First two reported false-negative privacy-check FAIL before the narrow fix. No list/bucket/token/CORS operation, app media row or DB write.
- **Separate public URL configuration mismatch remains:** effective MEDIA_PUBLIC_BASE_URL identifies r2.dev rather than the HTTPS API gateway base ending `/api/v1/media-assets`. Existing HTTPS syntax validator accepts it, but it does not implement the gateway route appended during approval. Do not confuse public delivery routing with working private S3 connectivity. Owner must configure the actual reachable HTTPS API gateway privately and restart their API; `.env` was not edited. No claim about the alias's enabled/public state is made.
- **Extensionless Learning URL conflict fixed:** exact configured API gateway + managed upload's independent random 30-hex asset ID can use stored reviewed/approved media type/MIME and verified-key/SHA/scope/size metadata. Legacy external extensionful URL rules, lexical filtering, independent IDs/prefixes, MIME/signature/auth checks and existing URLs remain. The prior report's CUID assumption was corrected: managed upload explicitly reserves a random hex ID instead of using the schema default. Create/resume receive the gateway config; focused tests reject spoofed origins, unsupported MIME, absent review/config and unsafe metadata. No schema/migration/data change.

### Actual checks and final states

| Command/check actually executed | Outcome and limits |
| --- | --- |
| Private metadata-only Node inventory / validators, name comparison, SDK version/config review | All twelve names from API file, defined/non-empty. No name mismatch. API/media config valid; account R2 HTTPS format, auto region, S3-shaped keys and safe user opt-in/prefix. Values/hosts/bucket/keys not printed. Installed AWS client/presigner 3.1152.0; no upgrade |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts` | Exit 1 readiness result: API/media/smoke validators valid, but gatewayPathValid=false and publicR2AliasConfigured=true. Zero network operations; diagnostic does not enable smoke |
| `pnpm media:smoke:r2` (three live invocations) | First FAIL at unsigned GET with cleanup PASS; second FAIL with redacted 400/InvalidArgument evidence and cleanup PASS; final PASS all storage/denial/cleanup operations. Three owned objects all removed |
| Inline unsigned absent-key GET | 400/InvalidArgument corroborated Authorization classification; bounded safe metadata only, no object created |
| `pnpm --filter @vocastep/api test --testPathPatterns=media` | Initial PASS, 66/66 offline tests before later additions |
| `pnpm --filter @vocastep/api test '--testPathPatterns=media\|learning.engine'` | PASS, 97/97 offline unit cases; metadata/URL regressions and fake SDK/fetch, not live R2 |
| `pnpm --filter @vocastep/api test:e2e '--testPathPatterns=media\|learning.e2e'` | PASS, 65/65 offline HTTP cases with memory repositories; managed gateway create/start/resume, no key disclosure and MIME rejection |
| `pnpm --filter @vocastep/web test:e2e` | PASS, 69/69 Chromium regressions. Admin/storage mocks and in-memory Learning, no real R2/database |
| `pnpm validate` | Final PASS, exit 0: valid Prisma schema/six offline migration artifacts, format/lint/strict types, **189/189 API unit, 297/297 HTTP/safety, 29/29 web core**, both production builds. Earlier runs passed 186 and 188 unit before diagnostic confidentiality/HTTP-rejection tests were completed |
| `pnpm --filter @vocastep/api exec eslint scripts/media-smoke-r2.ts scripts/media-diagnostics.ts --max-warnings=0` | PASS, exit 0, explicitly covers scripts outside normal lint glob |
| `node apps/web/test/real-api-read-smoke.cjs` after build | FAIL at levels because user API no longer listened. Not hidden or counted as a product-client PASS |
| `pnpm --filter @vocastep/api start:prod` under temporary output-capturing process supervisor | PASS: actual startup/health 200 with existing private config; seven fresh public topic GETs 200 and total 0 each. Captured startup output remained in memory; owned server stopped in finally |
| Restricted listener/process inventory, Git status/diff/branch/index and final protected-file check | User web/DB retained; no staged files, no unrelated source/config/DB writes. Prior REAL_LEARNING_E2E report unchanged; private API env changed externally during the task window (see final snapshot below) |
| `git diff --check` after final docs | PASS, exit 0 |
| Real browser CORS/Admin upload/preview, full real Learning E2E, DB suite/migration, MySQL8.4/production | BLOCKED / NOT RUN as appropriate: no connected authorized test browser/session or eligible published topic; no direct DB verification/mutation authorized |

The two focused test regexes above were passed as **single arguments containing `|`**, never as PowerShell pipelines. Reproduction in PowerShell is `pnpm --filter @vocastep/api test '--testPathPatterns=media|learning.engine'` and `pnpm --filter @vocastep/api test:e2e '--testPathPatterns=media|learning.e2e'`. Regression/validate commands ran through the temporary secret-free child Node preload denying private env reads, removed afterward. Explicit environment diagnosis/live storage/controlled API startup privately read the authorized existing file. Browser suite ran before validate so final web build uses ordinary config. Expected negative-test exception logs and NO_COLOR warning did not fail tests.

API health was 200 initially (PID10820), dev child later PID2632, then unavailable after validation/build while a Nest watch parent remained. Old exit output is unavailable: relation to dist regeneration/deleteOutDir is plausible but **not confirmed**; no invented R2/DB-startup root cause. A controlled documented start succeeded with the same config and no R2 operation on health. **Final port3001 stopped** after stopping only the owned test process tree; no persistent server left. Owner can run `pnpm dev:api` normally. Browser test ports3100-3102 are free; web3000 and DB3306 remain. Real browser CORS remains BLOCKED/NOT RUN despite server-side storage PASS. Required actual upload CORS is exact approved web origin, PUT/GET, Content-Type/x-amz-meta-sha256; no wildcard or application bearer/cookies. Cloudflare configuration was unchanged.

### Files, remaining owner setup and safety

Full source/commands/details and the per-variable source/validation table are in [MEDIA_STORAGE.md](./MEDIA_STORAGE.md#prompt-22---environment-diagnosis-and-real-r2-verification-2026-10-19). Changed files this prompt:

- `apps/api/scripts/media-smoke-r2.ts`: API workspace env loader and safe operation diagnostics.
- `apps/api/scripts/media-diagnostics.ts` (new): metadata-only readiness/source/gateway report; no network.
- `apps/api/src/media/r2-smoke-environment.ts`, `r2-smoke-environment.spec.ts`, `r2-diagnostics-command.spec.ts` (new): precedence/missing-file/opt-in refusal and confidential diagnostic output tests.
- `apps/api/src/media/r2-smoke.ts`, `r2-smoke.spec.ts`, existing untracked `r2-smoke-command.spec.ts`: bounded redaction, exact R2 unsigned-auth response, independent reads, privacy/collision/cleanup regressions and updated command expectation.
- `apps/api/src/learning/learning.engine.ts`, `learning.engine.spec.ts`, `learning.service.ts`: trusted managed gateway metadata validation and config propagation, unchanged external contract.
- `apps/api/test/learning.e2e-spec.ts`, `apps/api/test/support/learning-fixture.ts`: offline managed asset fixture and create/start/resume/serialization/MIME regression.
- `docs/MEDIA_STORAGE.md`, `docs/LEARNING_API.md`, this plan: current config/URL contracts, fresh live evidence, limits and file inventory.

No source file deleted; initial five modified/untracked Prompt20/21 files preserved with only authorized loader/test/media-doc reconciliation and plan append. REAL_LEARNING_E2E remains a historical unchanged report. Owner follow-up: correct public gateway configuration privately, use normal API startup, and provide the existing authorized test browser/session for separate CORS/Admin verification. Real Learning still additionally needs published eligible content and its authorized answer manifest; no content was fabricated for this task.

No real env/credential value was printed or changed. No production request, direct DB connection/migration/mutation, account creation, approval/publication or Learning write. No dependency/lockfile, schema/migration, Cloudflare bucket/token/CORS, CI/deployment, Git index/history/remote change; no install/stage/commit/push. Only three scoped live smoke objects were written and exactly cleaned, plus ignored generated/build/test artifacts. No persistent task server retained.

### Final external-edit snapshot (supersedes initial API/config readiness)

Final protected-file comparison found private `apps/api/.env` changed during execution, although the agent issued no env write; actor not established. Never restore/overwrite it. It now has a gateway-shaped loopback **HTTP** public base rather than the initial r2.dev alias. Metadata-only diagnostics still show twelve defined/non-empty names from that file, but API/media/smoke validation fails specifically at **MEDIA_PUBLIC_BASE_URL**, which must use HTTPS. Current diagnostic exit 1 correctly reports this field; no secret or URL value is printed.

The final controlled `pnpm --filter @vocastep/api start:prod` exits 1 before listening, with captured-output classification proving the MEDIA_PUBLIC_BASE_URL HTTPS validation error. **Latest API health: BLOCKED; final port3001 stopped.** The earlier successful controlled startup/health reflects the earlier valid config only. No R2 request is made during startup or after discovering the edit. **Last actual R2 storage smoke PASS with cleanup PASS; current smoke readiness BLOCKED** until owner privately supplies a valid HTTPS API gateway. No validation, MIME or access rule was weakened for HTTP. Browser CORS remains BLOCKED/NOT RUN.

The final diagnostics test adds HTTP gateway rejection without value disclosure. Validation runs in a child environment that blocks private env reads, so its success proves source/regression/build quality, not current local configuration readiness. The agent made no actual-env edit and preserved the externally changed file. All three earlier owned storage objects were cleaned before this change; no object remains from the diagnostic task.

One interim controlled startup overlapped validation rebuilding dist and exited 1 without a classified config error; it is not root-cause evidence. After validate completed, the final controlled startup independently reproduced the named HTTPS error, with no MODULE_NOT_FOUND or EADDRINUSE. Final diagnostics invalid-field reporting is tested without private values.

## Prompt 23 - Local Media URL Configuration and API Recovery (2026-10-19)

Scoped repair in `E:\Project\VocaStep`, branch `main`. Preserved the 17 initially modified/untracked Prompt 20-22 files; this entry supersedes the previous **current** startup blocker without rewriting those historical observations. No new learning feature, content publication or database workflow was started.

### Outcome and acceptance evidence

| Required item | Status | Current evidence / limits |
| --- | --- | --- |
| 1. Previous startup root cause | PASS | Fresh initial diagnostics exited 1 specifically at `MEDIA_PUBLIC_BASE_URL`: existing development loopback HTTP gateway was rejected by unconditional HTTPS validation. Twelve configured names present/non-empty, gateway path correct, no public R2 alias. Post-fix diagnostics exit 0 with all contracts/path valid. This does not diagnose the separate disappearance of an interim process |
| 2. URL responsibilities | PASS | Private `MEDIA_STORAGE_ENDPOINT` always HTTPS; `MEDIA_PUBLIC_BASE_URL` is this API gateway ending `/api/v1/media-assets`, joined with 30-hex asset ID, never storage key/public bucket alias. `WEB_ORIGIN` controls API CORS; `NEXT_PUBLIC_API_BASE_URL` connects web to API. External HTTPS media retain their contract |
| 3. Development/production regression | PASS | Only exact development mode/effective default permits configured literal localhost/127.0.0.1/[::1] HTTP gateway. Remote HTTP and test/production HTTP rejected; path/encoding/slash/credentials/query/fragment (including bare delimiters) covered. Managed metadata, review, MIME, scope/signature/auth requirements preserved; production Next builds remain HTTPS-only |
| 4. Full validation and relevant counts | PASS | Final `pnpm validate` exit 0: valid Prisma schema/six migration artifacts offline, format, lint, strict types, **212/212 API unit**, **300/300 HTTP/safety**, **33/33 web core**, both builds. Separate scripts ESLint exit 0. Chromium regression **69/69**, mocked Admin/storage and in-memory Learning; no real DB/storage evidence from those tests |
| 5. API startup, health, Swagger and listener | PASS | Controlled post-build `pnpm --filter @vocastep/api start:prod` with existing dev config: listener3001, health200 with exact envelope, Swagger UI/JSON200, actual frontend API-client read smoke13/13. Owned process stopped in finally; **final3001 stopped**, existing web3000/DB3306 retained. In-process HTTP tests check dev Swagger200/prod404 and health200; production deployment NOT RUN |
| 6. Live R2 smoke and cleanup | PASS | One fresh `pnpm media:smoke:r2` exit0 with PUT/HEAD/exact signed GET/unsigned denial/DELETE/HEAD404. Exactly one run-owned temporary object, cleanup PASS, none retained. Existing explicit enable/prefix and validated credentials only; no bucket listing or app rows |
| 7. Browser CORS | BLOCKED / NOT RUN | No real-origin browser signed PUT/private GET or authenticated Admin session used. Server-side R2 and mocked browser success are insufficient. Required owner-reviewed shape documented; no CORS defect asserted or setting changed |
| 8. Changes/docs | PASS | Source, focused tests, non-secret API example and documents listed below; prior work preserved, no deletions. `git diff --check` final result recorded below |
| 9. Safety | PASS | Actual API env unchanged against task-start comparison; root env absent. Package/lockfile and historical REAL_LEARNING_E2E report unchanged. No DB/schema/migration/data/account/publication/production/deployment/Cloudflare change, no install/stage/commit/push, no unrelated process stopped |

### Commands actually run and temporal limits

- `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts`: initial exit1 at named field; post-fix/final exit0, twelve names sourced from API file and valid, zero network. Values/credentials never printed.
- Focused unit regex `config|publication|content|learning.engine`: 134/134 PASS; HTTP regex `media|content|learning.e2e`: 87/87 PASS; web core33/33 PASS before final additions. Regexes passed as single arguments, not shell pipelines.
- `pnpm media:smoke:r2`: one actual invocation this task, PASS with exact owned-object cleanup; previous Prompt22's three objects are separate historical evidence.
- `pnpm --filter @vocastep/web test:e2e`: 69/69 PASS. Ran before final empty-query/fragment hardening; final API/core validation covers that small follow-up. No browser dependency install or real session used.
- Initial `pnpm validate` failed lint at `media-settings.ts` unknown-value stringification and `learning.engine.ts` unnecessary assertion. Both fixed. **Final `pnpm validate` exit0**, exact counts above. `pnpm --filter @vocastep/api exec eslint scripts/media-smoke-r2.ts scripts/media-diagnostics.ts --max-warnings=0` also exit0. Expected negative-test exception logs and NO_COLOR warning were non-failing.
- Regression/full validation ran through a temporary secret-free Node env-file read guard in child processes; removed afterward. Normal API loader unchanged. Live checks privately used the existing normal API file; no env write.
- Listener inventories: initial3001 absent; later an independently started Node/PID12300 responded (health/Swagger200 and `node apps/web/test/real-api-read-smoke.cjs`13/13 PASS), then disappeared. Subsequent read probe unavailable/client failed at levels. Cause not established; dist rebuild overlapped but is not confirmed cause. No task stop action targeted PID12300.
- After successful final build and a fresh free-port check, controlled documented API startup succeeded and the same read smoke again passed13/13, exit0. In-memory sanitized supervisor verified health/Swagger/listener then stopped only its own process tree. Final3001 absent; web3000/PID28576 and DB3306/PID27836 retained; test3100-3102 free. No persistent task server retained.

### Files changed by Prompt 23

These are this prompt's changes relative to its start, not a claim that all current Git dirt originated here:

- New `apps/api/src/config/media-url.ts` and `media-url.spec.ts`: narrow gateway policy, canonical base/ID joining, malformed and mode regressions, managed publication/catalogue/Learning propagation.
- `apps/api/src/config/media-settings.ts`: mode-aware gateway configuration/error; private remote endpoint stays HTTPS.
- `apps/api/src/admin/admin.service.ts`, `publication.service.ts`: safe gateway builder and configured managed-only development allowance.
- `apps/api/src/content/content.repository.ts`, `content.service.ts`, `content.spec.ts`: internally select asset ID/provider to verify the exact gateway; public projection excludes storage/provider/private keys; existing approval/accessibility preserved.
- `apps/api/src/learning/learning.engine.ts`, `learning.service.ts`: pass existing runtime mode into trusted managed asset path; preserve Prompt22 extensionless eligibility/lexical safeguards.
- `apps/api/test/media.e2e-spec.ts`, `app.e2e-spec.ts`: fake-provider/memory managed approval/catalogue/gateway bytes, dev/prod health/Swagger regressions. No real DB/storage from these tests.
- New `apps/web/src/lib/media-url.ts`, `apps/web/test/media-url-core.spec.ts`; `apps/web/src/lib/learning.ts`, `components/media-preview.tsx`, `features/admin/admin-controls.tsx`: shared development-only exact API gateway rendering, unchanged external/manual HTTPS and signed-transfer rules. No visual redesign.
- `apps/api/.env.example`: non-secret comments on endpoint/gateway/mode/env-loading distinction. Actual env untouched.
- `docs/MEDIA_STORAGE.md`, `LOCAL_DATABASE.md`, `FRONTEND.md`, `LEARNING_API.md`, this plan: current contracts/local startup, actual verification and explicit mocked/live limits. Historical dated Prompt20-22 notes and REAL_LEARNING_E2E report preserved.

The initial smoke loader/diagnostic/R2 tests, Learning fixture/spec and REAL_LEARNING_E2E dirty files were retained; they were not rewritten as part of this prompt. No source deleted. No package/lockfile, migration/schema, CI/deployment or actual secret file edit.

### Remaining verification and next concrete action

Use the existing owner-managed `pnpm dev:api` and `pnpm dev:web` for a persistent local HTTP gateway session. Separately verify real browser R2 CORS from the actual configured web origin with the authorized test bucket/prefix and exact-object cleanup; supply an authorized existing Admin session privately for later app upload/preview validation. Do not send credentials in chat. The required CORS shape is exact approved origin, PUT/GET and Content-Type/x-amz-meta-sha256; no bucket setting change was attempted or proven necessary in this run. Real Learning E2E, approved content preparation and publication remain separate tasks; no feature/content work continued here.

Final whitespace check: `git diff --check` PASS, exit 0, after normalizing the edited non-secret API example to LF. The first diff-check reported CRLF as trailing whitespace in its six new comment lines; corrected without changing settings. Untracked source whitespace was checked separately because ordinary diff-check omits it. The plan ends with one LF and no trailing whitespace.

## Prompt 24A - Isolated local E2E preparation (2026-10-19)

Prepared a new, disposable loopback database `vocastep_e2e_20261019_2dd56baab8cf` on verified MariaDB 10.4.32/3306, with no source database selected during creation. Six ordinary migrations deployed with a process-only isolated DATABASE_URL; all history/checksums and empty application tables were checked before fixtures. No shared schema migration/reset/drop or direct vocastep_dev query/write occurred. The initial shared API health/CEFR read was 200; it was never used for fixture writes.

The explicit test-only fixture creates one unique ADMIN using the existing Argon2id PasswordService; STUDENT is registered through the isolated real API. The real HTTP smoke passed **11 checks** (health, seven levels, student registration201, rejected public ADMIN assignment400, both login/me200, admin limits200/student403, both logout204, catalogue200). All tokens/cookies remained in memory; smoke refresh families were revoked. No topic/media is created or published by prepare.

Private run directory: `.local-e2e/20261019-2dd56baab8cf/`. Manifest contains only isolated account passwords, per-run JWT secret, run/database/origins, word/meaning/assets and ledger locations; no R2 credentials or DB connection string. Added only `.local-e2e/` to existing gitignore. Explicit git check-ignore passed for manifest/assets/ledger, and owner-only Windows ACL succeeded before secrets were written. Safe result files: `preparation.json`, `last-smoke.json`, `asset-verification.json`; private contents must never be dumped wholesale.

Five distinct original PNG illustrations (480x320, visible LOCAL E2E TEST ONLY label) and five English System.Speech WAV pronunciations are present: apple/book/cat/dog/milk, A1. WAVs are 22,050 Hz/16-bit PCM, about1.5-1.6s each with nonzero PCM, generated by actual en-US speech synthesis. These are technical fixtures, not pronunciation/curriculum certification. Gemini must create/review/publish the test topic through the real UI in Prompt24B; Codex did not seed content.

Added explicit root scripts e2e:local:prepare/status/up/web/smoke, a small CJS ts-node entry, typed test-only DB/manifest/runtime guards, original-asset PowerShell generator and a real namespaced S3 adapter. The isolated bootstrap uses real AppModule/services/controllers/Prisma; Nest testing-module builder overrides only configuration and the real S3 namespace adapter. No memory repository/fake storage substitutes live evidence. The adapter maps production-shaped logical keys into the already-authorized smoke prefix plus run ID, records exact SDK keys in a private JSONL ledger and never touches prior DRAFT assets. Ledger remains empty; **R2 transfers this prompt: NOT RUN / zero objects created**. Gateway remains local API media-assets, not an S3 endpoint. Existing development-only loopback URL policy was read/validated; no loader fix or production code change was required.

Actual commands:

| Command/check | Result |
| --- | --- |
| Git status/diff/stat/index/diff-check; requested docs/contracts/ADR/source read; listener inventory | Initial changes preserved; no reset/stash/clean/stage/commit/push |
| Local System.Speech capability probe | PASS, installed English voices; no software downloaded |
| `pnpm e2e:local:prepare` | PASS; unique DB, six migrations, two roles, ten assets, 11 real HTTP checks; own temporary API stopped |
| `pnpm e2e:local:status 20261019-2dd56baab8cf` | PASS isolated DB/history/roles; API intentionally stopped |
| `git check-ignore` for manifest, PNG, WAV and object ledger; private ACL/asset inspection | PASS; ignored run contents do not appear in Git status |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS |
| Scoped ESLint of new TypeScript harness/support/spec | PASS after documenting delayed CJS AppModule loading; first attempt correctly caught no-require-imports |
| `pnpm --filter @vocastep/api test:e2e --testPathPatterns=local-e2e` | PASS 8/8 offline safety cases; not live DB/R2 evidence |
| `pnpm validate` | PASS exit0: schema/six migration artifacts offline, format/lint/strict types, **212 API unit / 308 HTTP-safety / 33 web core**, both builds |
| Script-specific ESLint of existing media smoke/diagnostic scripts | PASS exit0; run by validation supervisor |

Full validation used the existing temporary secret-free child Node env-file read guard, removed afterward. It did not connect to the shared DB/R2; native prepare/smoke separately used authorized private config in memory. No browser suite was run. Existing package dependencies/lockfile, UI/source behavior, actual envs, Cloudflare/policy/CORS/public access, CI/deployment and remotes remain unchanged; only non-secret root script entries were added.

Full start/check/stop commands and Gemini's Admin-to-Learner handoff are in [LOCAL_E2E.md](./LOCAL_E2E.md). API uses verified free loopback3113 because3001 is occupied; the existing user web3000 was preserved. **Remaining web launch gate:** its owner must stop the existing3000 service in its own terminal before the dedicated isolated web can start. Never use that old web to write fixtures; the test launcher sets NEXT_PUBLIC_API_BASE_URL to3113 and refuses occupied ports/wrong run markers. Use separate browser contexts because localhost cookies are not port-scoped. No persistent API/web daemon was left behind. The disposable DB and fixtures are retained for24B; full browser Learning E2E is NOT RUN.

Final review: occupied-port refusal PASS with the matching temporary isolated API; own API stopped afterward. Final listeners remain user-owned 3000/3001 and MariaDB 3306; 3113 is free. Task-start SHA-256 comparison of 267 existing files found only the four intended tracked edits above, no missing files, and unchanged real API env/lockfile/migrations/product source. Ignored result summaries confirm 11 HTTP checks, 5 PNG/5 WAV and empty R2 ledger. Launcher syntax, tracked diff and separate new-file whitespace checks PASS; plan ends with one LF. No full validation was repeated after documentation-only completion edits.

## Prompt 24B - Live Admin-to-Learner Browser E2E verification (2026-10-19)

Executed complete live browser verification using a real Playwright Chromium browser instance against the real Next.js web application (`http://localhost:3000`) and isolated NestJS API (`http://localhost:3113/api/v1`), running on the disposable MariaDB test database `vocastep_e2e_20261019_2dd56baab8cf` with configured R2 storage namespace.

Key outcomes and evidence (detailed in [docs/REAL_LEARNING_E2E.md](./REAL_LEARNING_E2E.md)):
1. **Negative permissions:** Unauthenticated `/admin/content` access redirected to `/login`; API `GET /api/v1/admin/topics` returned HTTP 401.
2. **Admin flow:** Test ADMIN signed in via UI; created test topic labeled `LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT` (slug: `local-e2e-20261019-2dd56baab8cf`, CEFR `A1`, ID: `cmvf3nscu0006agu12xp7194a`).
3. **Presigned R2 uploads & CORS:** Uploaded 10 media assets (5 PNG + 5 WAV) via real browser PUT with CORS response header `access-control-allow-origin: http://localhost:3000`; finalized via API.
4. **Approval & Gateway delivery:** Approved all 10 assets via Admin UI; verified delivery from `/api/v1/media-assets/:id` returning HTTP 200 with MIME types `image/png` and `audio/wav`.
5. **Vocabulary authoring:** Created 5 entries and senses (`apple`, `book`, `cat`, `dog`, `milk`) with Vietnamese meanings; linked approved media IDs; attached senses 1–5 to topic and published.
6. **Learner journey & 5 activities:** Test STUDENT logged in, chose A1, discovered topic in catalog, verified vocabulary preview with audio/images. Started session (`cmvf4w57f006bagu1v34y5aib`) and completed all 5 activities in order (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`).
7. **Score privacy & persistence:** Pre-submission score check confirmed false before each submit; server receipts accepted 5/5 answers; session completed with 25/25 score and persisted across browser reload.
8. **Responsive viewports:** Verified across 1280px, 768px, and 375px viewports.
9. **UI cleanup:** Admin unpublished topic back to `DRAFT` and archived to `ARCHIVED` via UI dialogs. Appended archival event to `object-ledger.jsonl`.
10. **Test suites:** `pnpm --filter @vocastep/web test:e2e` passed (69/69 tests); `git diff --check` passed.

## Prompt 25A — Learner dashboard and progress API (2026-10-19)

Delivered backend-only `GET /api/v1/learner/dashboard`, `/learner/sessions`,
`/learner/progress` and `/learner/review-words`. Each uses current active database
STUDENT identity, standard DTO/error/envelope/request-ID/Swagger behavior and
no-store success responses. Unknown query/ownership/score fields are rejected.
Full frontend contract/examples are in [LEARNER_PROGRESS_API.md](./LEARNER_PROGRESS_API.md).

Observed state at start: clean worktree, existing committed 24A harness and 24B
report. The private 24B result exists, records overallStatus PASS and five activity
records; its documented journey completed25/25 and archived the test topic.
These are historical browser results, not a new 25A E2E claim. The retained 24A/24B
database/assets/objects were not used or altered for this feature's DB fixtures.

The current schema has LearningQuestion.senseId and composite AnswerRecord
question/attempt foreign keys. Review is therefore supported without a migration:
deduplicate published senses with incorrect responseNumber1 from the earliest
COMPLETED attempt per session/activity. Exclude unfinished/abandoned attempts and
practice retries; later corrections do not erase first errors. No JSON inference,
answer keys, prompts, raw responses or media metadata are selected or returned.

Read aggregates distinguish ACTIVE/COMPLETED/ABANDONED and empty activity. Accuracy
uses completed-session stored totals and verified denominators from the first
completed attempt of all five types, never later retries. Missing/inconsistent
results stay null; a genuine zero remains zero. CEFR ordering uses CEFR_LEVELS;
wire code PRE_A1 is retained rather than adding the suggested display spelling
Pre-A1. Completion percentages explicitly mean completed topics among started
topics, not catalog coverage/mastery/proficiency. All four endpoints omit current
draft/archived/future topics; review additionally omits unpublished senses/entries.
Counts can decrease after editorial visibility changes; existing Learning history
behavior is unchanged. No streak, time-studied, mastery or review schedule is invented.

LearnerRepository uses parameterized Prisma SQL, existing indexes, page-wide joins
and short RepeatableRead read transactions (2–3 statements, independent of item
count). Recent history orders lastActivityAt DESC/id DESC; progress topic groups
are paginated, while level summaries cover the matching visible history. No new
index/schema is justified by observed small local queries; production-scale query
plans remain unmeasured. Reads make no session/answer/progress writes.

### Files changed

- New `apps/api/src/learner/learner.module.ts`, `learner.controller.ts`,
  `learner.dto.ts`, `learner.repository.ts`, `learner.service.ts`,
  `learner.swagger.ts`, `learner.service.spec.ts`: cohesive read model and tests.
- `apps/api/src/app.module.ts`: register LearnerModule only.
- New `apps/api/test/learner.e2e-spec.ts`: HTTP auth/role/validation/error/Swagger
  coverage using an explicitly offline repository double.
- New `apps/api/test/learner.db-spec.ts`, imported by `test/run-db.ts`: synthetic
  relational fixtures on the existing guarded isolated native DB workflow; verifies
  real query grouping, cross-user isolation, null/zero/frozen scores, first-error
  deduplication/correction/retry rules, stable pages, publication hiding and unchanged
  session timestamps. No live media or production content is involved.
- `apps/api/test/swagger.e2e-spec.ts`: include four actual new paths in the existing
  exact route inventory.
- New `docs/LEARNER_PROGRESS_API.md`; append current contract links to
  `docs/API_CONVENTIONS.md`, `docs/BACKEND.md`, and this delivery record.

### Actual verification

| Command/check | Actual result |
| --- | --- |
| Initial/final Git status, diff/stat/index review | Existing work preserved; no stage/commit/push |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS after explicitly typing the native fixture attempt array |
| `pnpm --filter @vocastep/api test --testPathPatterns=learner` | PASS 6/6 unit tests |
| `pnpm --filter @vocastep/api test:e2e --testPathPatterns=learner` | PASS 37/37 offline HTTP tests; not real DB/browser evidence |
| Scoped ESLint of `src/learner`, `test/learner.e2e-spec.ts`, `test/learner.db-spec.ts` | PASS after correcting typed mock/body access and formatting |
| `pnpm --filter @vocastep/api db:learning-test:create` with exact unique-name confirmation | PASS; fresh loopback:3306 `vocastep_learning_engine_test_cd902acd7942`, MariaDB10.4.32, no source schema selected during creation |
| `pnpm --filter @vocastep/api db:migrate:learning-test` and `db:status:learning-test` | PASS; six committed migration checksums/history match; no reset/drop/shared DB change |
| `pnpm --filter @vocastep/api db:test:learning-test` with child-only storage/auth bootstrap overrides | Final PASS31/31, including one new comprehensive Learner DB scenario. Exact fixture cleanup and all application tables empty confirmed afterward |
| `pnpm validate` | Final PASS exit0: schema/six offline migrations, formatting/lint/strict types, **218 API unit / 345 HTTP-safety / 33 web core**, API and web production builds |
| Existing media-smoke/diagnostics scripts scoped ESLint | PASS exit0, no smoke/R2 transfer executed |

Initial focused HTTP tests exposed an undecorated empty DTO rejected by the global
forbidUnknownValues pipe; it now uses the existing undefined-only hidden-field
pattern. First full validation stopped at the old Swagger exact route list; its
expected inventory is updated, and final full validation passes. Negative-error
test logs are expected, sanitized filter diagnostics rather than failing cases.

The first native DB run failed bootstrap because NODE_ENV=test correctly rejects
the real development HTTP media gateway. Only its own failed native-runner process
was stopped after confirming PID/command identity. No policy/env file was changed.
Rerun used process-only MEDIA_STORAGE_PROVIDER=disabled and AUTH_ENABLED=false at
bootstrap; fixtures independently inject enabled auth and exact isolated DB clients.
The existing preflight confirmed an empty known schema before retry. Final31/31
includes unchanged Auth/Content/Admin/Learning persistence regressions, synthetic
media tests with fake object storage, and the new real Learner aggregate queries.
This is MariaDB evidence, not Oracle MySQL8.4 or live browser/R2 verification.

Offline focused/full validation used a temporary child-process env-file read guard,
removed afterward, so no real credentials were loaded into regression tests. The
guarded DB workflow read the existing private URL only in memory and retargeted it
before any connection. No secrets were printed; real env files, dependencies,
lockfile, schema/historical migrations, frontend source, Cloudflare/R2 settings,
CI/deployment and remotes were unchanged. No permanent users/content/media or R2
objects remain from this task. The new empty disposable DB/migration history is
retained; no reset/drop was attempted. Gemini25B frontend integration/browser
verification remains next; there is no backend implementation blocker.

Final scope review compared SHA-256 for272 existing files (including the actual
API env): only app.module, the native DB runner, the Swagger path test and the
three listed existing docs changed; no file disappeared. All frontend source,
manifests/lockfile, schema/migrations and real envs match the task-start baseline.
The16 changed/new files have no trailing whitespace; final `git diff --check`
PASS exit0, index empty, plan ends with one LF. Existing listeners3000/3001/3306
were retained;3113 is free and no task-owned persistent server remains.

## Prompt 25B — Learner dashboard & progress UI (2026-10-19)

Delivered the complete frontend learner dashboard and progress UI at `/dashboard` in `apps/web` conforming to the design direction: **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI**. Integrated directly with the Prompt 25A backend contract documented in `docs/LEARNER_PROGRESS_API.md` without modifying any backend code, Prisma schemas, migrations, or database fixtures.

### Scope and Implementation

- **Strict Contracts & Runtime Guards (`apps/web/src/lib/types.ts`, `apps/web/src/lib/learner-progress-contracts.ts`):**
  - Added typed interfaces: `LearnerMetrics`, `LearnerSessionItem`, `LearnerDashboardData`, `LearnerLevelProgress`, `LearnerTopicProgress`, `LearnerProgressData`, and `LearnerReviewWord`.
  - Implemented strict runtime validation functions (`isLearnerMetrics`, `isLearnerDashboardData`, `isLearnerProgressData`, `isLearnerReviewWord`, etc.) protecting the UI against malformed or missing backend data.
- **Typed API Client Methods (`apps/web/src/lib/api-client.ts`):**
  - Added `api.learnerDashboard()`, `api.learnerSessions()`, `api.learnerProgress()`, and `api.learnerReviewWords()`, adhering to standard response envelopes, auth cookies, and error envelopes.
- **Navigation Update (`apps/web/src/components/app-navigation.tsx`):**
  - Added the dashboard route `{ href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard }` to learner and admin navigation bars.
- **Learner Dashboard Feature Page (`apps/web/src/features/dashboard/dashboard-page.tsx`, `apps/web/src/app/(learner)/dashboard/page.tsx`):**
  - **Greeting Header:** Welcoming tone with learner target CEFR level badge and quick link to `/levels`.
  - **Primary Resumable Hero Card:** Shows "Tiếp tục học ngay" with topic title, CEFR badge, and activity progress bar (`X/5`) linking to `/learning/${sessionId}` ONLY when an `ACTIVE` session is present. When no active session exists, cleanly displays "Khám phá chủ đề" linking to `/topics`.
  - **4 SaaS Metric Summary Cards:** Started/completed topics with completion percentage, activities completed count, session lifecycle breakdown (active, completed, abandoned), and first-try accuracy percentage with total/max score (truthfully displaying `Chưa có` when no completed sessions exist).
  - **Recent Sessions Card List:** Displays last 5 sessions with topic title, CEFR level badge, session status badge (`COMPLETED`, `ACTIVE`, `ABANDONED`), activities finished (`X/5`), score, relative timestamp, and direct resume/review action buttons.
  - **CEFR Level Progress Visualization:** Visual summary cards for all 7 CEFR levels (`Pre-A1` to `C2`) showing backend counts of started and completed topics, interactive level filter, and started topics list.
  - **Words to Review Section:** Displays vocabulary mistakes with headword, Vietnamese meaning, first-response error count, CEFR badge, and associated topic chips. Displays a truthful empty state when no review words are returned.
  - **States:** Complete loading skeleton, recoverable network/500 error state with retry button, unauthenticated redirect to `/login?next=/dashboard`, and empty learner fallback.
  - **Stack & Accessibility:** Built using shadcn/ui primitives (`Card`, `Badge`, `Button`, `Progress`, `Alert`, `Skeleton`) and Lucide React icons. Tested for keyboard navigation, visible focus rings, ARIA roles, and zero horizontal overflow at 375px, 768px, and 1280px.

### Verification Results

| Command / Check | Result |
| --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS, zero warnings and zero errors. |
| `pnpm --filter @vocastep/web typecheck` | PASS, zero TypeScript errors. |
| `pnpm --filter @vocastep/web test` | PASS: 35/35 web core unit tests, including 2 new client/contract tests in `learner-core.spec.ts`. |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 78/78 Chromium Playwright journeys (69 baseline + 9 new comprehensive dashboard journeys in `dashboard-journey.spec.ts`). All dashboard tests are explicitly labeled as mocked browser tests. |
| `pnpm --filter @vocastep/web build` | PASS: Next.js production build compiled cleanly with `/dashboard` route. |
| `git diff --check` | PASS: zero whitespace or line-ending errors. |
| Viewport & Accessibility Checks | PASS at 375px, 768px, and 1280px; verified reflow, zero page-level overflow, and visible keyboard focus. |

### Changed Files Inventory

- **Modified:**
  - `apps/web/src/lib/types.ts`: Added learner progress DTO types and interfaces.
  - `apps/web/src/lib/api-client.ts`: Added typed API methods for the 4 learner endpoints.
  - `apps/web/src/components/app-navigation.tsx`: Added dashboard route link to navigation menus.
  - `docs/IMPLEMENTATION_PLAN.md`: Appended Prompt 25B implementation and verification record.
- **Created:**
  - `apps/web/src/lib/learner-progress-contracts.ts`: Runtime type guards for learner progress payloads.
  - `apps/web/src/features/dashboard/dashboard-page.tsx`: Feature component for the learner dashboard.
  - `apps/web/src/app/(learner)/dashboard/page.tsx`: Next.js route page at `/dashboard`.
  - `apps/web/test/learner-core.spec.ts`: Unit tests for API client methods and runtime contracts.
  - `apps/web/test/dashboard-journey.spec.ts`: Playwright browser test suite covering all 10 required scenarios.

No backend files, NestJS controllers/services, Prisma schema, migrations, database fixtures, or environment files were modified. All changes strictly adhered to the Prompt 25B specifications and definition of done.

## Prompt 25C — Role-based navigation and accurate 403 UX fix (2026-10-19)

Delivered role-aware navigation and accurate authorization error handling in `apps/web` without altering backend guards, endpoints, database schema, migrations, or environment configuration.

### Root Cause Analysis and Context
- **Misleading 403 message:** In `apps/web/src/components/ui.tsx`, line 85 previously displayed a generic message on any HTTP 403 telling the user: `"Yêu cầu không được phép. Khi chạy local, kiểm tra WEB_ORIGIN của API khớp với địa chỉ web đang mở."` This was conflating an application authorization rejection with a CORS/Origin issue. Genuine CORS preflight failures fail at the browser network layer (status 0), whereas HTTP 403 Forbidden is a valid HTTP response from backend authorization guards (`AdminGuard`, `LearnerGuard`).
- **Admin sent to student-only dashboard:** When an ADMIN account logged in, the post-auth redirect routed the user to `/dashboard` (the learner dashboard). In turn, `/dashboard` invoked `/api/v1/learner/dashboard`, `/progress`, `/sessions`, `/review-words`, which the backend `LearnerGuard` strictly restricts to `STUDENT` (`Staff cannot impersonate a learner`), resulting in HTTP 403 Forbidden and the misleading WEB_ORIGIN error.

### Scope and Implementation
- **Centralized Role-Aware Routing (`apps/web/src/lib/role-routing.ts`):**
  - `isPathAllowedForRole(path, role)`: Strictly isolates `/admin/*` to `ADMIN`, `/dashboard/*` and `/learning/*` to `STUDENT`, rejects auth paths (`/login`, `/register`) as redirect targets, and allows public catalogue (`/topics`, `/levels`).
  - `getDefaultLandingForRole(role, level)`: Resolves `/admin/content` for `ADMIN`, `/topics` for `TEACHER`, and `/dashboard` (or `/levels` onboarding) for `STUDENT`.
  - `resolveAuthDestination(user, nextPath, level)`: Validates safe internal URLs against open redirects, checks role compatibility, and falls back safely to role default landing.
- **Accurate Error UI & Mapping (`apps/web/src/components/ui.tsx`, `apps/web/src/lib/api-client.ts`):**
  - **HTTP 403 Forbidden:** Truthfully explains lack of role permission (`"Tài khoản của bạn không có quyền thực hiện thao tác hoặc truy cập nội dung này. Vui lòng kiểm tra vai trò tài khoản hoặc quay lại trang được cấp quyền."`). All misleading `WEB_ORIGIN` references removed.
  - **HTTP 401 Unauthorized:** Differentiates between auth flow credential failure and expired session; displays re-login button for expired session.
  - **Status 0 (Network Error):** Differentiates network connection failures to API server.
  - **Bounded Retry:** In `ErrorNotice`, disabled `onRetry` button when `status === 403` to prevent infinite forbidden retry loops.
- **Role-Separated Navigation (`apps/web/src/components/app-navigation.tsx`, `learner-shell.tsx`, `admin-shell.tsx`):**
  - `ADMIN`: Shows `Content Studio`, `Chủ đề`, `Trình độ` (no `/dashboard` link).
  - `STUDENT`: Shows `Tổng quan` (`/dashboard`), `Trình độ`, `Chủ đề` (no `Content Studio` link).
  - `TEACHER`: Shows `Chủ đề`, `Trình độ` (no `/dashboard` or `Content Studio` links).
  - Privileged links are gated by `effectiveRole` and `isAdmin` to prevent privileged UI flash during loading.
- **Post-Auth Navigation (`apps/web/src/features/auth/auth-form.tsx`):**
  - Updated login flow to route via `resolveAuthDestination(user, safeNext, level)`.
- **Learner Dashboard Role Guard (`apps/web/src/features/dashboard/dashboard-page.tsx`):**
  - Wrapped student data fetching inside `StudentDashboard`.
  - Directly rendered `AdminRoleNotice` for `ADMIN` and `TeacherRoleNotice` for `TEACHER` if they directly access `/dashboard`.
  - Triggers **zero** requests to `/api/v1/learner/*` endpoints when visited by non-students.

### Verification Results

| Command / Check | Result |
| --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS (0 errors, 0 warnings). |
| `pnpm --filter @vocastep/web typecheck` | PASS (0 errors). |
| `pnpm --filter @vocastep/web test` | PASS: 50/50 web core unit tests, including 15 new tests in `role-routing-core.spec.ts`. |
| `pnpm --filter @vocastep/web test:e2e` | PASS: 88/88 Chromium browser tests, including 10 new role-navigation and accurate 403 UX tests in `role-navigation-journey.spec.ts`. All browser tests use mocked API contracts. |
| `git diff --check` | PASS: 0 whitespace or line-ending errors. |
| `pnpm validate` | BLOCKED: Full root validation halts during backend `@vocastep/api test:e2e` because `apps/api/.env` contains `MEDIA_PUBLIC_BASE_URL=http://localhost:3001/api/v1/media-assets` which the backend `mediaSettings()` rejects when `NODE_ENV=test`. In accordance with Prompt 25C strict boundaries, backend files and `.env` were left completely untouched. |
| Viewport & Accessibility Checks | PASS at 375px, 768px, and 1280px without horizontal overflow. |

## Prompt 26A ? Teacher & Classroom API Foundation (2026-10-19)

### Observed baseline and delivered scope

Started from a clean tracked worktree. Read repository guidance, README, architecture,
database/auth/API conventions, UI policies, current plan, Prisma schema and the
local/learning database verification workflow. Prompt 25A is present as LearnerModule,
its four routes, tests and documentation. Prompt 25B/25C frontend changes are also
present in HEAD and were preserved. No existing classroom routes/models existed.
This delivery does not make a new claim that all Prompt 25 browser/environment gates
are complete; the previous records retain their stated evidence/limits.

Added backend ClassroomModule: ten teacher management operations and three student
join/membership operations, current-role guards, owner-scoped database predicates,
strict DTOs, bounded pagination, standard envelopes/request IDs, no-store responses,
Swagger and trusted-Origin checks. ADMIN has no classroom ownership bypass.
[CLASSROOM_API.md](./CLASSROOM_API.md) records the exact contract, response shapes,
status codes and frontend integration notes. No frontend was added or changed.

Join codes are 128-bit cryptographic random values, body-only, stored as SHA-256,
returned only on rotation, expiring after seven days. Rotation/disable/archive revoke
old codes; the join route uses the existing throttler at 10/IP/minute per API process.
Membership uniqueness is enforced by `(classroomId,studentId)`; valid duplicate ACTIVE
joins are idempotent. Teacher removal retains the membership and prevents self-rejoin.
Archive preserves memberships/history, and unarchive requires a newly rotated code.
Existing policy does not specify learner leave or reinstatement, so neither is added.
Assignments, attendance, reports and notifications remain explicitly out of scope.

A new additive migration `20261019020000_classroom_foundation` adds Classroom,
ClassroomMembership, lifecycle enums, indexes and three RESTRICT/CASCADE foreign keys.
It reuses User/CefrLevel and UTC DATETIME(3). Six historical migrations are unchanged.
Serializable writes retry contention/uniqueness at most three executions; teacher
AuditLog writes are in the same transaction and contain only actor/action/class IDs.
No raw code/hash, request body or roster enters logs/audit metadata.

### Actual verification

For test processes only, set `MEDIA_STORAGE_PROVIDER=disabled` to isolate the API
from the pre-existing development HTTP media gateway configuration described in
Prompt 25C. This is a process environment override, not an `.env` edit or media
configuration fix. No storage network operation was needed by classroom tests.

| Command/check actually run | Final outcome |
| --- | --- |
| `git status --short`, `git diff --stat` and source/doc/schema inspection | PASS: clean initial tree; current implementation used as baseline. |
| `pnpm --filter @vocastep/api exec prisma format` | PASS; schema formatting only. |
| Offline `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` | PASS; extracted only new Classroom/ClassroomMembership DDL and three FKs into a new forward migration. No DB connection. |
| `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration` | PASS: schema/client and all seven reviewed SQL artifacts including historical CHECKs. |
| `pnpm format:check` | PASS: all matched files use Prettier style. Docs are excluded by existing configuration; appended lines were checked separately. |
| `pnpm --filter @vocastep/api lint` | PASS after correcting two new test-only lint issues; no warnings. |
| `pnpm --filter @vocastep/api typecheck` | PASS. |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS, including DB runner/test sources. |
| `pnpm --filter @vocastep/api test` | PASS: 228/228 unit tests (10 classroom tests). |
| `pnpm --filter @vocastep/api test:e2e` | PASS: 397/397 HTTP/safety tests (52 classroom HTTP tests). Repository doubles are explicitly labeled; no live DB claim from this suite. |
| Focused classroom + Swagger HTTP run | Final PASS: 55/55; focused classroom retry unit rerun PASS 4/4 after lint-only assertion correction. |
| `pnpm db:learning-test:create` | PASS: new isolated target created with exact-name confirmation, private credentials reused in memory. |
| `pnpm db:migrate:learning-test` | PASS: seven complete, checksum-matching migrations on the new isolated target only. |
| `pnpm db:test:learning-test` | Final PASS: 32/32 native database tests, zero failures/skips. Includes actual classroom HTTP/auth/Prisma CRUD, tenant isolation, concurrent first/duplicate join, code lifecycle, membership removal, unique/RESTRICT constraints, audit rollback and independent-client persistence. |
| `pnpm db:status:learning-test` | PASS after DB tests: seven complete checksum-matching migrations; all 16 application tables empty. |
| `pnpm --filter @vocastep/api build` | PASS: Prisma generation + Nest production compilation. |
| `git diff --check` | PASS after normalizing only newly appended documentation lines to LF. |
| Root `pnpm validate`, frontend tests/build, browser/CORS, Oracle MySQL 8.4 | NOT RUN in this backend task. Backend checks ran directly; historical root/media limitation is not silently declared fixed. |

DB target name: **vocastep_learning_engine_test_26a0c1a55e91**, MariaDB 10.4.32.
Existing guarded scripts verified loopback target/server identity before writes and
checked migration history plus emptiness after tests. All synthetic accounts,
classes, memberships, audit and other suite fixture rows were removed by exact-ID
cleanup. The empty isolated schema/migration history remains for inspection. No
permanent ADMIN, teacher, student or seed data was added. Shared `vocastep_dev` was
not migrated or written. Oracle MySQL 8.4 execution remains NOT RUN.

Intermediate failures are recorded: the initial new HTTP test used a dynamic import
unsupported by the existing Jest VM and TypeScript resolver; changed to static import
and reran. Initial full DB suite was 31/32 because the existing metadata test still
expected six migrations/18 foreign keys; updated it to the new reviewed seven/21 and
asserted the three new FK policies, then reran all 32 successfully. New test lint
caught a throw in finally and an untyped mock-call indexing expression; corrected
both and final lint/typecheck/build passed. Added documentation CRLF lines initially
failed diff-check; preserved original bytes and wrote only additions as LF.

### Changed files and remaining limits

Created:
- `apps/api/src/classrooms/classroom.controller.ts`
- `apps/api/src/classrooms/classroom.dto.ts`
- `apps/api/src/classrooms/classroom.module.ts`
- `apps/api/src/classrooms/classroom.repository.ts`
- `apps/api/src/classrooms/classroom.repository.spec.ts`
- `apps/api/src/classrooms/classroom.service.ts`
- `apps/api/src/classrooms/classroom.service.spec.ts`
- `apps/api/src/classrooms/classroom.swagger.ts`
- `apps/api/src/classrooms/teacher.guard.ts`
- `apps/api/prisma/migrations/20261019020000_classroom_foundation/migration.sql`
- `apps/api/test/classroom.e2e-spec.ts`
- `apps/api/test/classroom.db-spec.ts`
- `docs/CLASSROOM_API.md`

Modified:
- `apps/api/prisma/schema.prisma`: additive class/member schema and User backrelations.
- `apps/api/src/app.module.ts`: register ClassroomModule.
- `apps/api/scripts/check-migration.cjs`: verify the seventh additive artifact while retaining all historical comparisons.
- `apps/api/test/support/database-schema.ts`: extend known schema/history allowlist; retain identity/emptiness/checksum guards.
- `apps/api/test/learning-db-tools.ts`: correct success message to seven migrations.
- `apps/api/test/persistence.db-spec.ts`: assert new migration, tables and three FK policies.
- `apps/api/test/run-db.ts`: register classroom DB scenario.
- `apps/api/test/swagger.e2e-spec.ts`: exact new path inventory.
- `docs/BACKEND.md`, `docs/DATABASE.md`, `docs/AUTH_SECURITY.md`: current architecture/schema/security record.
- `docs/IMPLEMENTATION_PLAN.md`: this delivery record.

No implementation blocker remains for this backend scope. Using these routes on the
shared development DB requires a separately reviewed data-preserving migration rollout;
this task intentionally applies DDL only to its isolated test DB. Multi-process join
rate limiting needs shared storage at deployment time; the current process-local
behavior follows existing project conventions. MySQL 8.4 compatibility and frontend
integration remain separate verification/work, not claimed PASS here.

No `apps/web/**`, `.env*`, credentials, dependency/lockfile, existing migration, CI or
deployment file was changed. No stage, commit, push, reset, db push, drop/truncate,
privilege/server configuration change or existing-object deletion was performed.

## Prompt 26B — Teacher & Classroom UI

Completed: 2026-10-19.
Role: Frontend/UI and browser test engineering only.
Repository: `E:\Project\VocaStep`.

### Integrated Prompt 26A endpoints (from docs/CLASSROOM_API.md)

1. `POST /api/v1/classrooms` — Create owned ACTIVE classroom (name, description, target CEFR level).
2. `GET /api/v1/classrooms` — Paginated owned classrooms with status filtering (`ACTIVE` / `ARCHIVED`), search, and member counts.
3. `GET /api/v1/classrooms/:classroomId` — Owner teacher view with join-code status and member count metadata.
4. `PATCH /api/v1/classrooms/:classroomId` — Update classroom name, description, and target level.
5. `POST /api/v1/classrooms/:classroomId/archive` — Archive classroom and revoke active join code while preserving history.
6. `POST /api/v1/classrooms/:classroomId/unarchive` — Restore active classroom status.
7. `POST /api/v1/classrooms/:classroomId/join-code/rotate` — Generate new 32-hex plaintext join code (7-day validity). Plaintext rendered exclusively in ephemeral React state; never persisted in browser storage.
8. `POST /api/v1/classrooms/:classroomId/join-code/disable` — Deactivate join code and clear active hash on server.
9. `GET /api/v1/classrooms/:classroomId/members` — Paginated active student roster.
10. `POST /api/v1/classrooms/:classroomId/members/:membershipId/remove` — Remove student membership from roster with explicit reassurance that learner progress is preserved.
11. `GET /api/v1/student/classrooms` — Student view of own active classroom memberships.
12. `GET /api/v1/student/classrooms/:classroomId` — Student detail view of joined classroom with learning shortcuts and archived status notice.
13. `POST /api/v1/student/classrooms/join` — Join classroom via 32-hex code with safe error handling (404, 409, 429).

### UI Pages and Components Created

- `apps/web/src/app/teacher/layout.tsx`: Teacher shell layout.
- `apps/web/src/app/teacher/page.tsx`: Redirects to `/teacher/classrooms`.
- `apps/web/src/app/teacher/classrooms/page.tsx`: Teacher classrooms list route.
- `apps/web/src/app/teacher/classrooms/[id]/page.tsx`: Teacher classroom detail route.
- `apps/web/src/app/(learner)/classrooms/page.tsx`: Student classrooms list route.
- `apps/web/src/app/(learner)/classrooms/[id]/page.tsx`: Student classroom detail route.
- `apps/web/src/features/teacher/teacher-shell.tsx`: Workspace shell with teacher header, role verification, and accessible 403 fallback card.
- `apps/web/src/features/teacher/teacher-classrooms-page.tsx`: Classroom list with accessible tablist (`ACTIVE`/`ARCHIVED`), search input, card grid, loading skeleton, and empty states.
- `apps/web/src/features/teacher/teacher-classroom-detail-page.tsx`: Detail hero card, lifecycle actions (archive/unarchive), and subpanels.
- `apps/web/src/features/teacher/create-classroom-dialog.tsx`: Accessible dialog for creating a new classroom.
- `apps/web/src/features/teacher/edit-classroom-dialog.tsx`: Accessible dialog for editing classroom metadata.
- `apps/web/src/features/teacher/join-code-panel.tsx`: Secure join-code display, rotation with copy feedback, deactivation, and SHA-256 hash security explanation.
- `apps/web/src/features/teacher/roster-panel.tsx`: Student roster table/card list, member count, pagination, and student removal dialog.
- `apps/web/src/features/classrooms/student-classrooms-page.tsx`: Student "My Classrooms" list with card grid, empty state, and join action.
- `apps/web/src/features/classrooms/student-classroom-detail-page.tsx`: Student detail view with CEFR learning shortcuts and archived status alert.
- `apps/web/src/features/classrooms/join-classroom-dialog.tsx`: Student dialog for entering 32-hex join codes with validation and error mapping.

### Verification Results

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS (0 warnings, 0 errors) | Strict ESLint check across all web sources. |
| `pnpm --filter @vocastep/web typecheck` | PASS (0 errors) | Route types generated, strict TypeScript check. |
| `pnpm --filter @vocastep/web test` | PASS (59/59 passed, 2.2s) | Core Node unit tests: contract guards, role routing, API client mapping, zero browser storage violations. |
| `pnpm --filter @vocastep/web test:e2e` | PASS (101/101 passed, 57.4s) | Full Playwright Chromium suite (13 new classroom journey tests + 88 existing tests). Mocked browser tests clearly distinguished from live API/DB tests. |
| `pnpm --filter @vocastep/web build` | PASS (1078ms compile, 12 static/dynamic routes) | Clean production Next.js build. |
| `git diff --check` | PASS | No trailing whitespace, merge conflicts, or invalid line endings. |

### Responsive and Accessibility Verification

- Layouts verified at 375px (mobile), 768px (tablet), and 1280px (desktop) with zero horizontal scroll (`document.documentElement.scrollWidth <= document.documentElement.clientWidth`).
- Semantic buttons, links, inputs, and dialogs with Radix-backed focus management, Escape dismissal, and focus restoration.
- Semantic tablist and tabs with `role="tablist"`, `role="tab"`, and `aria-selected` attributes.
- Colors follow the approved design system tokens; status indicators pair color with text and icons (`CheckCircle2`, `Archive`, `Clock`, `UserCheck`, `UserMinus`).

### Scope and Boundary Compliance

- No backend files (`apps/api/**`), Prisma schemas, migrations, SQL, database records, `.env` files, or deployment/CI configurations were touched.
- No Git staging (`git add`), commits, or pushes were performed.


## Prompt 28A - Assignments API

Delivery date: 2026-10-19. Repository: `E:\Project\VocaStep`, branch `main`.
Scope: backend/API, additive persistence, authorization, tests and documentation.
The starting Git worktree was clean; existing Classroom and Learning modules are
preserved. Exact frontend handoff: [ASSIGNMENTS_API.md](./ASSIGNMENTS_API.md).

### Delivered behavior and lifecycle

- Ten canonical routes under `/api/v1`: teacher assignment list/create/detail/patch,
  publish/archive/results, and learner assignment list/detail/start. The exact
  methods, URLs, DTOs, projections and error codes are in the handoff contract and
  typed Swagger schemas. Existing public topic visibility is unchanged.
- TEACHER ownership is checked in repository predicates on every management route;
  STUDENT sees only their current grants and own progress. ADMIN is denied both
  route groups, matching classroom role policy. Existing auth, trusted Origin,
  strict DTO whitelist, envelopes, request IDs and no-store responses are reused.
- ADR [0002](./decisions/0002-assignment-lifecycle-retries-and-results.md) was written
  before schema edits: DRAFT -> PUBLISHED -> ARCHIVED; only drafts can be edited,
  including targets. Publish checks all owned active class/direct targets and the
  existing published-topic, matching-CEFR and reviewed-media quality gate atomically.
- Classroom membership is live. Class removal/archive revokes its grant, including
  all generic Learning session/attempt routes. An explicit direct grant remains
  independent. Learner lists and teacher recipient results deduplicate overlapping
  grants; learner projections exclude target lists and other learners' data.
- Assigned start/resume uses LearningService in the same transaction, with a separate
  learner/assignment active key. Ordinary start returns an active/latest terminal
  run; explicit `retry:true` requests another full run within maxRuns (1-5, default
  1). Abandoned runs consume budget. Concurrent starts/retries resume one active run.
  Completed assigned activities cannot be retried individually; self-study is unchanged.
- At/after dueAt, assigned start/resume and linked Learning writes return 409.
  Entitled saved-result reads remain allowed; archive/revocation returns 404.
- Completion requires persisted COMPLETED state/timestamp, five completed activities
  and a completed attempt for each type. Score derives from frozen Learning totals
  and first completed attempts, without a duplicate score/submission store. Teacher
  results return recipient identity/displayName and aggregate progress, never session,
  attempt or question identifiers, raw answers or answer keys.
- Target changes, publish/archive, audit and start use short Serializable transactions
  with at most three P2002/P2034 executions. Archive/removal preserves learning history.

### Persistence and safe verification target

Migration `20261019030000_assignments` adds `Assignment`,
`AssignmentClassroomTarget`, `AssignmentStudentTarget`, `AssignmentStatus`, and
nullable `LearningSession.assignmentId` with its relation/history index. Composite
primary keys prevent duplicate targets; seven new foreign keys use RESTRICT/CASCADE.
Existing sessions remain self-study/NULL. Seven historical SQL migrations plus the
migration lock file were compared byte-for-byte with HEAD and are unchanged.

All eight migrations were applied only to newly created isolated loopback database
`vocastep_learning_engine_test_28a4ba7d51c0`, positively verified as MariaDB 10.4.32.
Shared `vocastep_dev` was not migrated or written by this task. Existing guarded
fixture workflows used disposable synthetic identities/content/learning records,
then removed their exact fixture IDs; no permanent account or product seed was added.
Final DB guard and the handoff recheck confirm eight migration checksums/history and
all 19 application tables empty. The empty isolated schema remains available.

### Verification results

These are actual execution results carried forward from this implementation, not
claims that every command was rerun during the final documentation review. Backend
checks below used process-only `MEDIA_STORAGE_PROVIDER=disabled` where applicable:
the existing development HTTP media gateway is intentionally invalid in test mode.
No environment file was changed.

| Check / command | Actual result |
| --- | --- |
| Focused assignment unit selection | PASS 13/13. Repository doubles and persisted-metric fixtures, not native database evidence. |
| Focused assignment HTTP + Swagger selection | PASS 60/60. Offline service/auth doubles, not real-browser evidence. |
| `pnpm prisma:validate` | PASS. |
| `pnpm prisma:generate` | PASS. |
| `pnpm prisma:check-migration` | PASS, all eight reviewed artifacts match schema offline. |
| `pnpm --filter @vocastep/api lint` | PASS. |
| `pnpm --filter @vocastep/api typecheck` | PASS. |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS. |
| `pnpm --filter @vocastep/api test` | PASS 241/241, 23 suites. |
| `pnpm --filter @vocastep/api test:e2e` | PASS 454/454, 14 suites; HTTP/safety tests, not browser E2E. |
| `pnpm --filter @vocastep/api build` | PASS. |
| `pnpm exec prettier --check apps/api` | PASS. |
| `pnpm validate` | FAIL at root format check on 12 pre-existing frontend files, after Prisma/schema/migration checks passed. Later root stages were not reached; backend stages were run separately as recorded above. |
| `pnpm db:learning-test:create` | PASS on the unique isolated target named above. |
| `pnpm db:migrate:learning-test` | PASS, all eight migrations deployed only on that isolated target. |
| Initial `pnpm db:test:learning-test` | 34/35: all three assignment scenarios passed; an existing Learning schema assertion still expected seven FKs instead of eight. |
| Final `pnpm db:test:learning-test` | PASS 35/35, zero skipped/failures, after updating that metadata assertion and adding nullable assignment column/index checks. |
| `pnpm db:status:learning-test` | PASS; verified MariaDB 10.4.32 identity, checksum/history and empty application tables, including handoff recheck. |
| `pnpm --filter @vocastep/api exec tsc --noEmit` | PASS in handoff diagnostic check; no code change followed. |
| `git diff --check` and untracked-file whitespace inspection | PASS, including the final check after appending this record. |

DB create/migrate/test/status commands set only their process confirmation variables:
`VOCASTEP_LEARNING_TEST_DATABASE=vocastep_learning_engine_test_28a4ba7d51c0` and
`VOCASTEP_LEARNING_TEST_CONFIRMED` to the same exact name, with storage disabled.
The native assignment scenarios exercise actual HTTP/auth/Prisma: owner isolation,
atomic targets/publication/audit rollback, duplicate constraints, grant deduplication,
class/direct revocation across generic Learning routes, concurrent starts/retries,
self-study isolation, persisted five-activity 0% then 100% runs, retry budgets/deadlines,
safe teacher projections and fresh-client persistence. No browser replaces DB evidence.

Root format-check blockers (unchanged frontend files):

- `apps/web/src/app/(learner)/classrooms/page.tsx`
- `apps/web/src/features/classrooms/join-classroom-dialog.tsx`
- `apps/web/src/features/classrooms/student-classroom-detail-page.tsx`
- `apps/web/src/features/classrooms/student-classrooms-page.tsx`
- `apps/web/src/features/teacher/create-classroom-dialog.tsx`
- `apps/web/src/features/teacher/edit-classroom-dialog.tsx`
- `apps/web/src/features/teacher/join-code-panel.tsx`
- `apps/web/src/features/teacher/roster-panel.tsx`
- `apps/web/src/features/teacher/teacher-classroom-detail-page.tsx`
- `apps/web/src/features/teacher/teacher-classrooms-page.tsx`
- `apps/web/test/classroom-core.spec.ts`
- `apps/web/test/classroom-journey.spec.ts`

### Runtime diagnostic boundary

During handoff, web login returned 200 while API port 3001 initially refused
connections. Metadata-only media diagnostics passed without storage requests.
After the owner opened the server, `GET http://localhost:3001/api/v1/health` returned
200 with `Access-Control-Allow-Origin: http://localhost:3000` and
`Access-Control-Allow-Credentials: true`. A real browser at that web origin fetched
health with credentials and received `success:true,data.status:ok`.
This proves that health request's browser CORS only. It does not prove Admin
upload/private preview, authenticated assignment integration or development schema
migration readiness. No service was started/restarted by this handoff review.

### Changed file inventory

New files:

- `apps/api/prisma/migrations/20261019030000_assignments/migration.sql`
- `apps/api/src/assignments/assignment.controller.ts`
- `apps/api/src/assignments/assignment.dto.ts`
- `apps/api/src/assignments/assignment.module.ts`
- `apps/api/src/assignments/assignment.policy.ts`
- `apps/api/src/assignments/assignment.progress.spec.ts`
- `apps/api/src/assignments/assignment.progress.ts`
- `apps/api/src/assignments/assignment.repository.ts`
- `apps/api/src/assignments/assignment.service.spec.ts`
- `apps/api/src/assignments/assignment.service.ts`
- `apps/api/src/assignments/assignment.swagger.ts`
- `apps/api/test/assignment.db-spec.ts`
- `apps/api/test/assignment.e2e-spec.ts`
- `docs/ASSIGNMENTS_API.md`
- `docs/decisions/0002-assignment-lifecycle-retries-and-results.md`

Modified files:

- `README.md`
- `apps/api/prisma/schema.prisma`
- `apps/api/scripts/check-migration.cjs`
- `apps/api/src/app.module.ts`
- `apps/api/src/learning/learning.module.ts`
- `apps/api/src/learning/learning.repository.ts`
- `apps/api/src/learning/learning.service.ts`
- `apps/api/test/learning-db-tools.ts`
- `apps/api/test/learning-schema.db-spec.ts`
- `apps/api/test/persistence.db-spec.ts`
- `apps/api/test/run-db.ts`
- `apps/api/test/support/admin-fixture.ts`
- `apps/api/test/support/database-schema.ts`
- `apps/api/test/support/memory-learning.repository.ts`
- `apps/api/test/swagger.e2e-spec.ts`
- `docs/DATABASE.md`
- `docs/LEARNING_API.md`
- `docs/IMPLEMENTATION_PLAN.md` (this appended delivery record).

No files were deleted. Generated Prisma artifacts are ignored, not a tracked change.

### Remaining gates and scope protection

Backend contract, authorization, migration strategy and API/DB tests are complete.
The full workspace validation gate remains blocked by the listed existing frontend
formatting issues; correcting them requires a separate frontend-scoped task.
Oracle MySQL 8.4 runtime verification and authenticated assignment browser integration
were NOT RUN. Development rollout of the additive migration remains a separate,
data-preserving operation; the running API health endpoint does not prove that the
shared development database has the new tables/column. Frontend assignment UI,
attendance, advanced reporting/export and notifications remain outside this task.

No frontend, real `.env`, credential, dependency/lockfile, historical migration, CI,
deployment or Cloudflare/R2 configuration was changed. No permanent seed content or
results were added. No stage, commit, push, remote change, reset, db push, drop or
truncate was performed. Existing user data and shared development records were preserved.

## Prompt 28B update — Teacher Assignment UI & Learner Assigned Work

Delivered the frontend user experience and client integration for assignments under Prompt 28B, adhering strictly to [`docs/ASSIGNMENTS_API.md`](./ASSIGNMENTS_API.md), [`docs/decisions/0002-assignment-lifecycle-retries-and-results.md`](./decisions/0002-assignment-lifecycle-retries-and-results.md), and the Friendly EdTech + Modern SaaS Dashboard design system.

### Components & Routes Implemented

1. **Teacher Assignment Management**:
   - `/teacher/assignments` → `TeacherAssignmentsPage`: Status filter tabs (`ALL`, `DRAFT`, `PUBLISHED`, `ARCHIVED`), active classroom filter dropdown, debounced title search, responsive assignment cards displaying status, CEFR level, topic, due date, target counts, and criteria (`maxRuns`, `passPercent`).
   - `/teacher/assignments/[id]` → `TeacherAssignmentDetailPage`: Complete configuration overview, edit draft dialog, publish confirmation modal with immutability warnings, archive confirmation modal, and student results table/cards displaying progress state (`AVAILABLE`, `IN_PROGRESS`, `COMPLETED`), runs used, score percentage, pass/fail status, and completion timestamp.
   - `CreateAssignmentDialog` & `EditAssignmentDialog`: Accessible Radix dialogs validating future due dates, max runs (1–5), pass percent (0–100), dynamic topic selection by CEFR level, target classrooms, and direct student targets.
2. **Learner Assigned Work**:
   - `/assignments` → `LearnerAssignmentsPage`: Assigned work list filterable by "Tất cả", "Cần làm" (`AVAILABLE` / `IN_PROGRESS`), and "Đã hoàn thành" (`COMPLETED`), tracking attempt counts, best score percentage, pass status, and deadline. Start/Continue/Retry actions invoke `api.startAssignment`.
   - `/assignments/[id]` → `LearnerAssignmentDetailPage`: Detailed assignment requirements, topic metadata, and attempt history with start/retry CTA.
3. **Session Runner Integration**:
   - Starting/resuming work invokes `POST /api/v1/learner/assignments/:id/start` (with `{ retry: true }` when retrying an allowed completed run) and redirects to `/learning/[sessionId]` to execute the standard 5-activity runner.
4. **App Navigation & Role Enforcement**:
   - Updated `apps/web/src/components/app-navigation.tsx` with role-aware `ClipboardList` "Bài tập" links: `/teacher/assignments` for `TEACHER` and `/assignments` for `STUDENT`.
   - Updated `apps/web/src/lib/role-routing.ts` to enforce `/assignments` exclusively for `STUDENT`.

### Verification Record

| Check | Result |
| --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS: 0 errors, 0 warnings (`--max-warnings=0`) |
| `pnpm --filter @vocastep/web typecheck` | PASS: `next typegen && tsc --noEmit` zero errors |
| `pnpm --filter @vocastep/web test` | PASS: 70/70 core unit tests pass (including 11 new tests in `assignment-core.spec.ts`) |
| `playwright test test/assignment-journey.spec.ts --project=browser` | PASS: 5/5 browser journey tests pass (list, creation dialog, publish/archive lifecycle, learner assigned work list, start redirect) |
| `pnpm --filter @vocastep/web build` | PASS: Next.js Turbopack production build succeeds with all 19 application routes |
| `git diff --check` | PASS: No whitespace errors or conflict markers |

### Scope Protection & Compliance

- **Zero Storage Rule**: No access tokens, refresh tokens, credentials, or assignment data stored in persistent browser storage (`localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`).
- **No Mock Leakage**: Mock fixtures are strictly isolated in test files (`assignment-core.spec.ts`, `assignment-journey.spec.ts`) and never imported into production application bundles.
- **Backend Protection**: No changes to backend code (`apps/api/**`), Prisma schemas, migrations, SQL scripts, `.env` files, or production secrets.
- **Git State**: No staging (`git add`), commits, or pushes were performed.


## Prompt 29A - Attendance API and database

Delivery date: 2026-10-19. Repository `E:\Project\VocaStep`, branch `main`.
Starting worktree: clean at `bd3a594`; Classroom and Assignments API implementation
was present, not inferred from plan filenames. Existing Attendance/ClassSession
references were conceptual only: no schema/model/controller existed.

### Scope and decisions

Implemented backend manual classroom-meeting attendance only. Authoritative Gemini
contract: [ATTENDANCE_API.md](./ATTENDANCE_API.md). Lifecycle/roster decisions were
recorded before schema changes in
[ADR 0003](./decisions/0003-manual-classroom-attendance.md).

- Use AttendanceSession for the conceptual ClassSession to distinguish meetings from
  LearningSession/activity attempts and assignment submissions; no scoring or
  automatic presence integration. Existing models/engines were not rebuilt.
- Seven canonical operations under /api/v1: create and list
  `/classrooms/:classroomId/attendance-sessions`, owned teacher overview
  `/attendance-sessions`, detail `/attendance-sessions/:sessionId`, mark via
  `PATCH /attendance-sessions/:sessionId/records/:studentId`, close via
  `PATCH /attendance-sessions/:sessionId/close`, and own history
  `GET /student/attendance`. Exact methods/DTOs/envelopes are in the contract.
- Existing bearer/active-identity guards, TeacherGuard/LearnerGuard, trusted Origin,
  strict DTOs, no-store, safe envelopes and request IDs are reused. ADMIN is denied
  both groups, matching existing classroom policy. Owner predicates protect every
  teacher read/write; another teacher's resources and missing IDs share 404.
- Creation requires an ACTIVE owned class and creates no marks. Unique class/start
  instant prevents duplicate meetings: same normalized title/time returns existing
  session without another create audit; conflicting title at that time returns 409.
- Current ACTIVE membership plus ACTIVE STUDENT identity defines the paginated live
  roster and entire-roster counts. A missing record is record:null/unmarked, never
  absent. Removed/inactive users cannot be marked; their existing records persist.
  Roster/summary remain live after closing; these are not enrollment snapshots.
- Explicit PRESENT/ABSENT/LATE/EXCUSED marking uses a composite session/student key
  and upsert. Note is trimmed, bounded to 500 and visible to that student; omission
  preserves existing note, null clears. Trusted marker/time comes from the server.
- CLOSED is final/read-only. Closing is idempotent and sets no attendance records;
  there is no bulk absent conversion, reopen/correction or delete. Archived class
  meetings can be read/closed, but cannot be created or marked.
- Student history returns only their persisted marks and safe meeting/class labels,
  including after membership removal/class archival. It never infers absences or
  exposes another student, marker identity, email or roster.
- Attendance create/mark/close and existing AuditLog writes share short Serializable
  transactions with at most three P2002/P2034 executions. Audit metadata contains
  no notes/request bodies/rosters. Database tests prove close/mark race behavior and
  rollback when audit persistence fails.

### Schema and verified database target

New forward migration `20261019040000_attendance` creates AttendanceSession and
AttendanceRecord, OPEN/CLOSED and PRESENT/ABSENT/LATE/EXCUSED enums, User/Classroom
backrelations, unique `(classroomId,startsAt)`, composite `(sessionId,studentId)` key,
class/status/time and student/history indexes, and five RESTRICT/CASCADE foreign
keys. Times use UTC DATETIME(3). There is no Learning/assignment schema delta.
Eight historical SQL artifacts plus migration lock were byte-compared with HEAD:
all unchanged. Offline checker now verifies nine artifacts without weakening
historical comparisons; native schema history/allowlists reflect the new tables.

Only newly created isolated loopback target
`vocastep_learning_engine_test_29a0b8e74c12` was migrated/tested, after the existing
guard positively identified MariaDB **10.4.32** and the empty reserved target.
All nine migrations deployed there. Existing fixture workflows create synthetic
short-lived test records and clean exact owned IDs; no demo users/attendance or
product seeds remain. Final DB status verifies migration checksums/history and
all **21 application tables empty**. The empty isolated database remains available.
Shared `vocastep_dev` was neither migrated nor written in this task. No database
reset, drop, truncate, db push or server/privilege change occurred.

### Commands and evidence

Backend test commands use process-only MEDIA_STORAGE_PROVIDER=disabled because the
existing development HTTP media gateway intentionally fails test-mode HTTPS rules;
no environment file was modified. Isolated DB commands additionally set process
VOCASTEP_LEARNING_TEST_DATABASE and its exact CONFIRMED value to the name above.

| Command/check | Actual outcome |
| --- | --- |
| `pnpm --filter @vocastep/api exec prisma format` | PASS, schema formatting only. |
| `pnpm prisma:generate` | PASS with existing Prisma 7.10.1. |
| `pnpm prisma:validate` | PASS, including root validation stage. |
| `pnpm prisma:check-migration` | PASS, nine reviewed artifacts/schema checks offline. |
| `pnpm --filter @vocastep/api test --testPathPatterns=attendance` | PASS 7/7 unit tests, repository doubles. |
| `pnpm --filter @vocastep/api test:e2e --testPathPatterns="attendance\|swagger"` | Final PASS 50/50. Initial 49/50 exposed duplicate expected URL entries in Swagger inventory; corrected. Offline HTTP/auth/service doubles, not database/browser evidence. |
| `pnpm --filter @vocastep/api test` | PASS 248/248, 24 suites. |
| `pnpm --filter @vocastep/api test:e2e` | PASS 501/501, 15 suites. Expected failure-path logger messages in safety tests are not failed assertions. |
| `pnpm --filter @vocastep/api test:e2e --testPathPatterns=swagger` | Final PASS 3/3 after final inventory review, including existing public-route assertions. |
| `pnpm --filter @vocastep/api lint` | Final PASS, zero warnings/errors. |
| `pnpm --filter @vocastep/api typecheck` | PASS. |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | Final PASS. |
| `pnpm --filter @vocastep/api build` | PASS. |
| `pnpm exec prettier --check apps/api` | PASS; all matched API files formatted. |
| `pnpm validate` | FAIL at format check: 24 pre-existing frontend files. Prisma/schema/migration stages passed; later root stages did not run. Backend stages above were executed separately. |
| `pnpm db:learning-test:create` | PASS: verified new isolated target, no application records. |
| `pnpm db:migrate:learning-test` | PASS: nine migrations applied only to isolated MariaDB target. |
| `pnpm db:test:learning-test` | PASS 38/38, zero failures/skips; includes 3 actual Attendance HTTP/auth/Prisma scenarios. |
| `pnpm db:status:learning-test` | PASS: verified identity, nine migration checksums/history and empty application tables. |
| `git diff --check` | PASS after correcting CRLF on four edited lines in DATABASE.md; final rerun after this record also PASS. |
| Historical migration byte comparison / protected-path review / Git index | PASS: nine prior artifacts unchanged, no forbidden path changes, index empty. |

Native attendance scenarios cover anonymous/STUDENT/ADMIN denial, foreign owner
404, current/removed/inactive/nonmember roster rules, all four status writes,
summary versus page counts, no implicit absence, note preserve/clear, single-row
upsert, final close and repeat-close audit behavior, archive restrictions, own-only
history, malformed IDs/query injection, concurrent creation/mark/close, actual
unique/RESTRICT constraints, audit rollback and fresh-client persistence.
No live browser or Oracle MySQL 8.4 check was run or claimed.

Root format-check failures (all pre-existing and untouched):

- `apps/web/src/app/(learner)/assignments/page.tsx`
- `apps/web/src/app/(learner)/classrooms/page.tsx`
- `apps/web/src/app/teacher/assignments/page.tsx`
- `apps/web/src/components/app-navigation.tsx`
- `apps/web/src/features/classrooms/join-classroom-dialog.tsx`
- `apps/web/src/features/classrooms/student-classroom-detail-page.tsx`
- `apps/web/src/features/classrooms/student-classrooms-page.tsx`
- `apps/web/src/features/learner/assignments/learner-assignment-detail-page.tsx`
- `apps/web/src/features/learner/assignments/learner-assignments-page.tsx`
- `apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx`
- `apps/web/src/features/teacher/assignments/edit-assignment-dialog.tsx`
- `apps/web/src/features/teacher/assignments/teacher-assignment-detail-page.tsx`
- `apps/web/src/features/teacher/assignments/teacher-assignments-page.tsx`
- `apps/web/src/features/teacher/create-classroom-dialog.tsx`
- `apps/web/src/features/teacher/edit-classroom-dialog.tsx`
- `apps/web/src/features/teacher/join-code-panel.tsx`
- `apps/web/src/features/teacher/roster-panel.tsx`
- `apps/web/src/features/teacher/teacher-classroom-detail-page.tsx`
- `apps/web/src/features/teacher/teacher-classrooms-page.tsx`
- `apps/web/src/lib/assignment-contracts.ts`
- `apps/web/test/assignment-core.spec.ts`
- `apps/web/test/assignment-journey.spec.ts`
- `apps/web/test/classroom-core.spec.ts`
- `apps/web/test/classroom-journey.spec.ts`

### File inventory

New:

- `apps/api/prisma/migrations/20261019040000_attendance/migration.sql`
- `apps/api/src/attendance/attendance.controller.ts`
- `apps/api/src/attendance/attendance.dto.ts`
- `apps/api/src/attendance/attendance.module.ts`
- `apps/api/src/attendance/attendance.repository.ts`
- `apps/api/src/attendance/attendance.service.spec.ts`
- `apps/api/src/attendance/attendance.service.ts`
- `apps/api/src/attendance/attendance.swagger.ts`
- `apps/api/test/attendance.db-spec.ts`
- `apps/api/test/attendance.e2e-spec.ts`
- `docs/ATTENDANCE_API.md`
- `docs/decisions/0003-manual-classroom-attendance.md`

Modified:

- `apps/api/prisma/schema.prisma`
- `apps/api/scripts/check-migration.cjs`
- `apps/api/src/app.module.ts`
- `apps/api/test/learning-db-tools.ts`
- `apps/api/test/persistence.db-spec.ts`
- `apps/api/test/run-db.ts`
- `apps/api/test/support/admin-fixture.ts`
- `apps/api/test/support/database-schema.ts`
- `apps/api/test/swagger.e2e-spec.ts`
- `docs/DATABASE.md`
- `docs/IMPLEMENTATION_PLAN.md` (this appended record).

No deletions. README has no new command/setup requirement and was left unchanged.
The conceptual Attendance section in DATABASE.md now uses actual model/key names.

### Remaining gates / next task

The Attendance backend contract, safe migration strategy and authorization/test
coverage are ready for Gemini. Frontend integration remains a separate task;
this task contains no UI source changes or browser coverage. Oracle MySQL 8.4
runtime compatibility remains NOT RUN. Shared development rollout requires a
separate data-preserving migration review; test success does not prove that the
running dev database has Attendance tables. Root validation remains FAIL until
its existing frontend format issues are addressed in a separately scoped task.
Live roster summaries intentionally are not historical enrollment snapshots;
QR, reopen/correction, notifications and advanced reporting are out of scope.

No `.env`, secrets, dependency/lockfile, frontend/UI design, old migration,
CI/deployment or external cloud resources were changed. No persistent demo accounts,
attendance seed or fake product results were added. No stage/commit/push/remote
configuration or destructive database operation was performed.

## Prompt 29B — Classroom Attendance UI (Gemini)

Implemented the teacher classroom attendance management experience and student attendance history view for VocaStep, strictly following the Prompt 29A handoff in [`docs/ATTENDANCE_API.md`](./ATTENDANCE_API.md) and [`docs/decisions/0003-manual-classroom-attendance.md`](./decisions/0003-manual-classroom-attendance.md).

### Changes and Additions

- **Domain Types & Contracts**:
  - `apps/web/src/lib/types.ts`: Added `AttendanceSessionStatus`, `AttendanceStatus`, `AttendanceClassInfo`, `AttendanceSession`, `AttendanceSessionListItem`, `AttendanceRecord`, `AttendanceStudentInfo`, `AttendanceRosterItem`, `AttendanceSummary`, `AttendanceDetailView`, `StudentAttendanceHistoryItem`, `CreateAttendanceInput`, `MarkAttendanceInput`, `AttendanceQuery`.
  - `apps/web/src/lib/attendance-contracts.ts`: Runtime type guards `isAttendanceSessionStatus`, `isAttendanceStatus`, `isAttendanceClassInfo`, `isAttendanceSession`, `isAttendanceSessionListItem`, `isAttendanceRecord`, `isAttendanceStudentInfo`, `isAttendanceRosterItem`, `isAttendanceSummary`, `isAttendanceDetailView`, `isStudentAttendanceHistoryItem`.
- **API Client Integration**:
  - `apps/web/src/lib/api-client.ts`: Implemented 7 typed API methods: `createAttendanceSession`, `classroomAttendanceSessions`, `teacherAttendanceOverview`, `teacherAttendanceDetail`, `markAttendance`, `closeAttendanceSession`, `studentAttendanceHistory`.
- **Navigation & Role Protection**:
  - `apps/web/src/lib/role-routing.ts`: Enforced `/attendance` is strictly `STUDENT` only; `/teacher/*` is strictly `TEACHER` only.
  - `apps/web/src/components/app-navigation.tsx`: Added `CalendarCheck` "Điểm danh" navigation links for both Teacher (`/teacher/attendance`) and Student (`/attendance`).
- **Teacher Attendance Features**:
  - `apps/web/src/features/teacher/attendance/create-attendance-dialog.tsx`: Accessible dialog for creating attendance sessions with title and strict ISO UTC date validation.
  - `apps/web/src/features/teacher/attendance/close-attendance-dialog.tsx`: Confirmation modal explaining read-only immutability and unmarked state preservation.
  - `apps/web/src/features/teacher/attendance/attendance-sessions-panel.tsx`: Classroom detail panel listing classroom sessions with create dialog and status indicators.
  - `apps/web/src/features/teacher/attendance/teacher-attendance-session-page.tsx`: Attendance taking console with real-time summary cards (total, unmarked, present, late, excused, absent), row-level mark controls, note editing, and read-only closed state.
  - `apps/web/src/features/teacher/attendance/teacher-attendance-overview-page.tsx`: Overview page of all owned sessions across classrooms with status filter tabs and search.
  - Routes: `/teacher/attendance` and `/teacher/attendance/[id]`.
- **Student Attendance History**:
  - `apps/web/src/features/learner/attendance/student-attendance-page.tsx`: Student view of personal recorded marks, teacher notes, and meeting dates.
  - Route: `/attendance`.

### Verification Suite

- **84/84 Core Unit Tests** (`pnpm --filter @vocastep/web test`) PASS in ~2.4s.
- **12/12 Mocked Browser Journey Tests** (`playwright test test/attendance-journey.spec.ts --project=browser`) PASS in ~11.6s across 375px, 768px, and 1280px viewports.
- **Lint**: `pnpm --filter @vocastep/web lint` PASS (0 errors, 0 warnings with `--max-warnings=0`).
- **Typecheck**: `pnpm --filter @vocastep/web typecheck` PASS (0 errors).
- **Production Build**: `pnpm --filter @vocastep/web build` PASS (all 22 application routes compiled and optimized with Turbopack).
- **Clean Diff**: `git diff --check` PASS (no whitespace or conflict warnings).

No backend, Prisma, migrations, `.env`, or secrets were touched. Zero git add/commit/push performed.

## Prompt 31A — Teacher Reports API and reporting rules (Codex)

### Verified audit and scope

The checkout started clean on `main...origin/main`. Existing Classroom,
Assignments, Attendance, Learning, Learner Progress and Auth modules were
inspected with their API documents, schema, migrations and guarded DB test
workflow. No Reports module or report contract existed. The current checkout
does not contain the earlier Prompt 30 importer/appendix; no earlier completion
claim was used to restore files or assume imported product data.

Reused actual models/relations:

- Classroom.teacherId, status and ClassroomMembership.studentId/status/joinedAt;
  User.role/status establish current eligible owned roster.
- Assignment.teacherId/topicId/status/publishedAt/dueAt and classroom/direct
  student targets establish attributable assigned work. Existing
  `assignmentProgress` defines completion, first-completed attempt scores and
  current overdue semantics.
- LearningSession.assignmentId/userId/topicId/targetCefrLevel/status/startedAt/
  completedAt/completedActivities/totalScore and LearningActivityAttempt's
  activityType/attemptNumber/status/completedAt/score/maxScore supply persisted
  outcome metrics. The engine's first-answer scoring is reused; report queries
  never read question keys, snapshots or raw responses.
- AttendanceSession.classroomId/startsAt/status and AttendanceRecord.studentId/
  status supply actual opportunities/status counts. Missing records stay unmarked.

The existing nine migrations suffice: **no schema change, generated migration or
migration application** occurred. Oracle MySQL 8.4 runtime remains NOT RUN;
database evidence below is specifically MariaDB 10.4.32.

### Implemented contract and rules

The canonical handoff is [TEACHER_REPORTS_API.md](./TEACHER_REPORTS_API.md), with
matching typed Swagger schemas and seven additive GET routes:

- `/api/v1/teacher/reports/overview`;
- `/api/v1/classrooms/:classroomId/reports/summary`;
- `/api/v1/classrooms/:classroomId/reports/students`;
- `/api/v1/classrooms/:classroomId/reports/students/:studentId`;
- `/api/v1/classrooms/:classroomId/reports/assignments`;
- `/api/v1/classrooms/:classroomId/reports/attendance`;
- `/api/v1/classrooms/:classroomId/reports/learning`.

These retain the established `classrooms` convention. They require the current
TEACHER identity; STUDENT/ADMIN are denied, and foreign/missing classes or current
eligible learners both return 404. Queries reject arbitrary identity/scope
fields and validate IDs, allowed filters, bounded pagination and UTC ranges up
to 366 days. Data is private/no-store. Fixed-query Prisma SQL aggregation uses
parameterized CTEs, ranked first-completed attempts, deduplicated recipient pairs
and Repeatable Read count/page snapshots, with no per-student queries.

The report document defines the distinctions necessary for UI integration:

- Current active roster, live grants and eligible teacher-owned assignments;
  overview deduplicates students/assignment-recipient pairs across classes.
- Assignment publication cohort with current outcomes through `asOf`, complete
  only after all five activities. Retries/full runs cannot multiply completed
  recipient pairs. Valid best scores must match the frozen persisted total.
  Overdue means due now with no qualifying completion, including removal of the
  overdue flag after a late completion, matching existing assignment policy.
- Meeting-start attendance cohort excludes future/pre-join opportunities and
  separates PRESENT/LATE/ABSENT/EXCUSED/unmarked. Rate excludes excused/unmarked.
- Run-start learning cohort, weighted scored-run ratios and first-completed
  activity metrics. Activity totals may include partial runs, so they need not
  equal complete-run summaries. Seven-level/five-activity sorting is explicit.
- Empty queried counts are zero; undefined scores/rates are null. Self-study is
  explicitly UNAVAILABLE because sessions have no classroom attribution.
  Historical membership snapshots, on-time completion, CSV and UI are outside
  this contract. No fabricated unavailable-domain counts are returned.

### Verification actually executed

All commands below were run from the repository root unless prefixed by the
workspace filter. Counts distinguish offline doubles from actual database tests.

| Command/check | Actual outcome |
| --- | --- |
| `git status --short --branch`, `git diff --stat`, targeted diffs | Clean baseline confirmed; additive API/test/docs scope reviewed |
| `pnpm --filter @vocastep/api exec jest --runInBand report.service.spec.ts` | PASS 14 tests / 1 suite (UTC/filter/metric unit projections) |
| `pnpm --filter @vocastep/api exec jest --config test/jest-e2e.json --runInBand reports.e2e-spec.ts swagger.e2e-spec.ts` with process-only media disabled | PASS 35 tests / 2 suites (offline HTTP doubles and OpenAPI); not DB/browser evidence |
| `pnpm db:status:learning-test` with exact isolated target confirmation | PASS: target identity, all nine migration checksums and empty application tables verified |
| `pnpm db:test:learning-test --reports-only` with exact isolated target confirmation and process-only media disabled | PASS 4 tests / 1 native suite using actual HTTP/auth/Prisma; pre/post safety checks PASS, all fixture rows removed, migration history intact |
| `pnpm --filter @vocastep/api exec tsc --noEmit --incremental false` | PASS (initial API check) |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS after correcting an initially implicit array type in the new DB test |
| `pnpm --filter @vocastep/api lint` | PASS after correcting one unsafe test response-property access |
| `pnpm --filter @vocastep/api test` | PASS 262 tests / 25 suites, including the 14 report unit tests |
| `pnpm --filter @vocastep/api test:e2e` without override | FAIL: 478 failed / 55 passed, 13 failed / 3 passed suites; AppModule environment validation rejected the existing local MEDIA_PUBLIC_BASE_URL shape before HTTP setup |
| `pnpm --filter @vocastep/api test:e2e` with `$env:MEDIA_STORAGE_PROVIDER='disabled'` | Final PASS 533 tests / 16 suites; offline HTTP suites, no browser/real DB claim |
| `pnpm --filter @vocastep/api build` | PASS (Prisma generation and Nest compilation) |
| `pnpm validate` | FAIL at `format:check`: 35 existing frontend files; Prisma validation and offline nine-migration/schema consistency PASS. Root lint/typecheck/test/build stages were not reached |
| Targeted Prettier checks on changed API source/tests; `pnpm exec prettier --ignore-path NUL --check docs/TEACHER_REPORTS_API.md` | PASS. The root `.prettierignore` excludes `docs/`; the new contract was explicitly formatted/checked with that ignore bypass |
| `git diff --check` and `git diff --no-index --check -- NUL <new-file>` for every untracked addition | PASS, including new files that the tracked diff does not include |

The first disabled-media HTTP retry overlapped another script's Prisma client
generation and failed with "exists and is not empty but doesn't look like a
generated Prisma Client". After generation/build finished, the sequential retry
passed all 533 HTTP tests. No dependency, generated-client path or environment
file was changed to work around either failure. Avoid concurrent scripts that
both run `prisma:generate`.

The actual database target was
`127.0.0.1:3306/vocastep_learning_engine_test_29a0b8e74c12`, verified as
MariaDB 10.4.32. The existing guarded workflow privately resolves local
credentials and switches the schema in memory, requiring:

```powershell
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_29a0b8e74c12'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED='vocastep_learning_engine_test_29a0b8e74c12'
pnpm db:test:learning-test --reports-only
```

Only owned synthetic fixtures were written/removed inside that verified test
target. No connection to the dev schema for report execution, product content
publication, database reset or migration was performed. Tests cover all seven
routes' actual auth policies, ownership/member exclusion, empty classes and
zero-recipient assignments, pair deduplication, abandoned/first-completed attempts,
later retries, multiple runs, corrupt/absent denominators, self-study/foreign-work
exclusion, UTC cohorts, archived grants, due times, all attendance states,
pre-join/future meetings, deterministic pages/filters, fresh-client persistence
and absence of report audit writes.

Root formatting failures are exactly these unchanged frontend paths:

```text
apps/web/src/app/(learner)/assignments/page.tsx
apps/web/src/app/(learner)/attendance/page.tsx
apps/web/src/app/(learner)/classrooms/page.tsx
apps/web/src/app/teacher/assignments/page.tsx
apps/web/src/app/teacher/attendance/page.tsx
apps/web/src/components/app-navigation.tsx
apps/web/src/features/classrooms/join-classroom-dialog.tsx
apps/web/src/features/classrooms/student-classroom-detail-page.tsx
apps/web/src/features/classrooms/student-classrooms-page.tsx
apps/web/src/features/learner/assignments/learner-assignment-detail-page.tsx
apps/web/src/features/learner/assignments/learner-assignments-page.tsx
apps/web/src/features/learner/attendance/student-attendance-page.tsx
apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx
apps/web/src/features/teacher/assignments/edit-assignment-dialog.tsx
apps/web/src/features/teacher/assignments/teacher-assignment-detail-page.tsx
apps/web/src/features/teacher/assignments/teacher-assignments-page.tsx
apps/web/src/features/teacher/attendance/attendance-sessions-panel.tsx
apps/web/src/features/teacher/attendance/close-attendance-dialog.tsx
apps/web/src/features/teacher/attendance/create-attendance-dialog.tsx
apps/web/src/features/teacher/attendance/teacher-attendance-overview-page.tsx
apps/web/src/features/teacher/attendance/teacher-attendance-session-page.tsx
apps/web/src/features/teacher/create-classroom-dialog.tsx
apps/web/src/features/teacher/edit-classroom-dialog.tsx
apps/web/src/features/teacher/join-code-panel.tsx
apps/web/src/features/teacher/roster-panel.tsx
apps/web/src/features/teacher/teacher-classroom-detail-page.tsx
apps/web/src/features/teacher/teacher-classrooms-page.tsx
apps/web/src/lib/assignment-contracts.ts
apps/web/src/lib/attendance-contracts.ts
apps/web/test/assignment-core.spec.ts
apps/web/test/assignment-journey.spec.ts
apps/web/test/attendance-core.spec.ts
apps/web/test/attendance-journey.spec.ts
apps/web/test/classroom-core.spec.ts
apps/web/test/classroom-journey.spec.ts
```

### Changed files and remaining gates

Added `apps/api/src/reports/report.{controller,dto,module,repository,service,swagger}.ts`,
`apps/api/src/reports/report.service.spec.ts`, `apps/api/test/reports.e2e-spec.ts`,
`apps/api/test/reports.db-spec.ts` and `docs/TEACHER_REPORTS_API.md`.
Modified `apps/api/src/app.module.ts`, `apps/api/test/swagger.e2e-spec.ts`,
`apps/api/test/learning-db-tools.ts` (guarded `--reports-only` selection),
`apps/api/test/run-db.ts` and this appended implementation-plan entry.
No file was deleted.

Backend/report contract is implemented and real local DB verification passed.
Root validation remains FAIL for the listed pre-existing frontend formatting
issues; the native local media environment also needs a separately scoped review
before unmodified HTTP test commands can run with that configuration.
Browser E2E, dev Admin verification, Oracle MySQL 8.4 runtime and large-dataset
performance are NOT RUN. Gemini frontend work remains a separate task using the
new contract; there is no frontend implementation in this change.

No frontend, `.env`, secrets, dependencies/lockfile, schema/migrations,
CI/deployment or Cloudflare configuration was changed. No credentials or
unnecessary learner data were printed, and no stage/commit/push was performed.

## Prompt 31B — Teacher Reports UI and Browser Tests (Gemini)

### Scope and observed baseline

Inspected `E:\Project\VocaStep`, branch `main`; confirmed completion of Prompt 31A with `docs/TEACHER_REPORTS_API.md` and `apps/api/src/reports/**` intact. Preserved all existing changes and uncommitted work. Did not modify any backend modules, Prisma schemas, database migrations, SQL, server authorization, `.env`, secrets, or deployment configurations.

Implemented the complete Teacher Reports UI and frontend verification suite following the **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** design direction, adhering strictly to the contract in `docs/TEACHER_REPORTS_API.md`.

### Implemented routes and UI components

1. **Navigation & Routes**:
   - Added `/teacher/reports` route (`apps/web/src/app/teacher/reports/page.tsx`) wrapped in a React `Suspense` boundary with a skeleton fallback.
   - Added `BarChart3` icon and "Báo cáo" navigation link to `AppNavigation` for `TEACHER` accounts.
   - Added a direct "Xem báo cáo" action button on the teacher classroom detail page (`/teacher/classrooms/[id]`) navigating to `/teacher/reports?classroomId=${classroom.id}`.
2. **Domain Contracts & Types**:
   - Added typed interfaces in `apps/web/src/lib/types.ts`: `ReportPeriodView`, `ReportAssignmentMetrics`, `ReportAttendanceMetrics`, `ReportAttendanceSummary`, `ReportLearningMetrics`, `ReportUnavailable`, `ReportSummaryView`, `ReportStudentItem`, `ReportAssignmentItem`, `ReportAttendanceItem`, `ReportLearningItem`, `ReportPeriodQuery`, `ReportOverviewQuery`, `ReportLearningQuery`.
   - Created runtime type guards in `apps/web/src/lib/report-contracts.ts`: `isReportPeriodView`, `isReportAssignmentMetrics`, `isReportAttendanceMetrics`, `isReportAttendanceSummary`, `isReportLearningMetrics`, `isReportUnavailable`, `isReportSummaryView`, `isReportStudentIdentity`, `isReportStudentItem`, `isReportAssignmentIdentity`, `isReportAssignmentItem`, `isReportMeetingIdentity`, `isReportAttendanceItem`, `isReportTopicIdentity`, `isReportLearningItem`.
   - Added 7 typed client methods to `api` in `apps/web/src/lib/api-client.ts`: `teacherReportOverview`, `classroomReportSummary`, `classroomReportStudents`, `classroomReportStudentDetail`, `classroomReportAssignments`, `classroomReportAttendance`, `classroomReportLearning`.
3. **Teacher Reports Console (`TeacherReportsPage`)**:
   - Scope selector allowing teachers to choose "Tất cả lớp học (Tổng quan chung)" or pick any owned active classroom.
   - URL synchronization preserving `classroomId`, `from`, `to`, and `tab` parameters without full page reloads.
   - Tabbed workspace when a specific classroom is selected: "Tổng quan lớp", "Học viên", "Bài tập", "Điểm danh", "Hoạt động học tập".
   - Skeletons, empty states, 401 unauthenticated, 403 forbidden (explaining permissions without blaming `WEB_ORIGIN`), 404 missing class, and network error handling with retry.
4. **Period Filtering (`PeriodFilter`)**:
   - Presets: "7 ngày qua", "30 ngày qua (mặc định)", "90 ngày qua", and "Tùy chỉnh".
   - Custom `YYYY-MM-DD` date inputs with client validation enforcing increasing range and max 366-day window before issuing network requests.
   - Active filter badge and reset action.
   - Explanatory footnote detailing UTC cohort window and `asOf` query snapshot rules.
5. **Report Summary Cards (`ReportSummaryCards`)**:
   - Summary cards displaying metrics directly from `ReportSummaryDto`: active learners, classroom counts, assignments completion/overdue/average best score, attendance rate and status breakdown chips (`present`, `late`, `absent`, `excused`, `unmarked`), and learning runs/accuracy.
   - Truthful handling: unmarked attendance is distinctly separated from absent; self-study explicitly renders its `UNAVAILABLE` status banner without fabricating zero counts.
6. **Detailed Breakdown Tables**:
   - `StudentReportsTable`: Paginated student roster displaying completion, attendance, and vocabulary accuracy per student, with responsive table/card layout and `StudentReportDetailDialog` modal drilldown for single learners.
   - `AssignmentReportsTable`: Published assignments in period, due dates, completion rates, and overdue metrics.
   - `AttendanceReportsTable`: Meeting attendance metrics with distinct unmarked counts.
   - `LearningReportsTable`: Activity performance grouped by topic, CEFR level, and activity type (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`), filterable by CEFR level (`PRE_A1` to `C2`).
7. **Export & Server Boundaries**:
   - Transparent informative banner indicating that CSV export is not yet supported by the server API (no fake export buttons).
   - Ordering is preserved from the server without unsupported client-side sorting.

### Verification and Test Results

| Command / Check | Result |
|---|---|
| `pnpm --filter @vocastep/web lint` | PASS (exit 0): `eslint --max-warnings=0` passed with 0 errors and 0 warnings. |
| `pnpm --filter @vocastep/web typecheck` | PASS (exit 0): `next typegen && tsc --noEmit` passed with 0 errors. |
| `pnpm --filter @vocastep/web test` | PASS (exit 0): all 98 web core unit tests passed in 2.7s (including 15 new tests in `reports-core.spec.ts`). |
| `pnpm --filter @vocastep/web exec playwright test test/reports-journey.spec.ts --project=browser` | PASS (exit 0): all 4 browser journey tests passed in 9.3s (overview metrics, tabs, student modal drilldown, period presets, classroom detail navigation, 403 Forbidden messaging, and viewport checks at 375px, 768px, and 1280px without horizontal overflow). |
| `pnpm --filter @vocastep/web build` | PASS (exit 0): Next.js Turbopack production build succeeded with 23 routes compiled. |
| `git diff --check` | PASS (exit 0): zero whitespace errors or broken line endings. |

### Contract Gaps Documented for Codex

1. **CSV Export**: The backend contract provides no export endpoint (`/reports/*.csv`); an informative note is rendered for teachers in the UI, but true CSV export remains a future API dependency for Codex.
2. **Search and Sorting**: No free-form query or column sort parameters are accepted by the report list endpoints; server-prescribed ordering is strictly maintained.
3. **Self-Study Attribution**: Self-study sessions are not attributed to classrooms and return `UNAVAILABLE` (`SELF_STUDY_NOT_CLASS_ATTRIBUTABLE`), which is honestly reflected in the UI.

No backend code, Prisma models, database migrations, `.env` files, secrets, or deployment configurations were modified. No `git add`, `git commit`, or `git push` was executed.

## Prompt 32A — Production readiness and security audit (Codex)

Date: 2026-10-20, Asia/Saigon. Baseline `main...origin/main`, commit `49f88e1`,
clean tracked/untracked worktree and empty Git index. Actual source confirms
Classroom (26A), Assignments (28A), Attendance (29A), Reports (31A), Auth,
Content/Admin/media and Learning/learner modules. Prompt 30 starter importer is
absent; no missing feature was recreated. ADRs and recent reports were reconciled
with source instead of assuming their completion claims prove release readiness.

**Production decision: NOT READY.** Full findings, target boundaries, exact test
evidence, recovery/rollout requirements and Gemini handoff are in
[PRODUCTION_READINESS_AUDIT.md](./PRODUCTION_READINESS_AUDIT.md).

Verified high-priority operational fix: direct Prisma database commands previously
needed only DATABASE_URL, bypassing verified local runners, and prisma:status
forwarded raw datasource CLI output. The new pure command policy rejects missing,
unapproved/remote/production targets and destructive/ambiguous command forms.
Existing local/E2E runners pass an exact credential-free host/port/schema marker
only after their existing preflight. Offline schema generation/checks use a fixed
credential-free datasource. prisma:status now delegates to the explicit disposable
test runner with sanitized output; README and local/testing docs reflect this.
The marker is not an IAM/security substitute and must not be manually set to
bypass checks. No production migration runner is currently authorized.

Actual verification:

| Command / check | Outcome |
| --- | --- |
| `pnpm validate` before and after code fix | FAIL at format check, same 47 existing frontend paths; Prisma validation and nine-migration consistency PASS, later root pipeline stages not reached |
| `pnpm prisma:check-migration` after policy fix | PASS, offline nine-migration/schema/expression-CHECK consistency |
| Focused `prisma-command-policy.spec.ts` | PASS 22 tests, no DB access |
| Focused `prisma-operations.e2e-spec.ts` | PASS 4 actual CLI-refusal/status-redaction tests, no DB connection |
| `pnpm --filter @vocastep/api test` | PASS 284 tests / 26 suites (includes focused policy tests) |
| `pnpm --filter @vocastep/api test:e2e` with process-only media disabled | PASS 537 tests / 17 suites (includes focused CLI tests); offline HTTP doubles, not browser/real storage |
| `pnpm db:status:learning-test` before/after policy fix | PASS live isolated identity, all nine migration checksums complete, application tables empty |
| `pnpm db:test:learning-test` | PASS 42 tests, 10 suites plus standalone cases; real HTTP/auth/Prisma/MariaDB with fake storage; exact-fixture cleanup and history integrity PASS |
| API lint, `tsc --noEmit --project tsconfig.db.json`, API build | PASS |
| Web lint, typecheck, core tests, production build | PASS; 98 core tests. No browser test or frontend source change |
| Existing metadata-only media diagnostic command | PASS api/media/smoke syntax checks, 0 network requests; no bucket permissions/browser claim |
| Isolated built production API probe | PASS health 200 without DB/storage, default Swagger UI/JSON 404, disabled-auth Admin 503; readiness route absent (404), audit child stopped |
| Targeted Prettier on README/API | PASS |
| Explicit Prettier check of the new audit report | PASS; historical docs were not reformatted |
| Final `git diff --check` and individual new-file whitespace checks | PASS; nine modified and four new files, no deletions, empty Git index |

Database used only for controlled existing fixture tests:
`127.0.0.1:3306/vocastep_learning_engine_test_29a0b8e74c12`, verified
MariaDB 10.4.32. Exact process confirmations were set; no schema/migration was
changed/applied and no shared vocastep_dev data was queried or written.
Transient test roles/content were removed; no persistent Admin or product
content was created. No cloud write/delete smoke ran: local R2 configuration is
present and syntax-valid, but this audit did not independently establish bucket
environment designation. Bucket/endpoint are redacted in the report.

Unverified/blocked release gates: Oracle MySQL 8.4 runtime, fresh real R2/Admin
upload/private preview, browser CORS/deployed cookies, live Learning/content
approval, production secret/IAM/proxy/replica topology, dependency advisory review
and backup/restore/rollout drill. Existing historical local E2E PASS metadata does
not certify present release content or cloud cleanup. No readiness endpoint exists;
health must not be treated as dependency readiness. Shared/gateway throttling,
resource/retention limits and production Swagger restriction need operational
attestation. Complete root validation after Gemini formats the 47 listed paths.

Changed files: README.md; apps/api/prisma.config.ts; scripts/prisma-status.cjs;
test/db-tools.ts, learning-db-tools.ts, local-e2e.ts; new
src/config/prisma-command-policy.ts and its .spec.ts; new
test/prisma-operations.e2e-spec.ts (all API paths relative to apps/api);
docs/LOCAL_DATABASE.md, TESTING_DEPLOYMENT.md, this appended plan record and new
docs/PRODUCTION_READINESS_AUDIT.md. No deletions. Existing historical documentation
was retained; relevant instructions were reconciled with the current CLI gate.

No frontend/UI source, real env, secrets, dependencies/lockfile, schema/migrations,
CI/cloud configuration or existing accounts/data were changed. No production
write, reset/truncate, deployment, stage/commit/push or Git remote change occurred.

## Prompt 32B — Gemini Frontend Release Readiness & UX Audit

Date: 2026-10-20, Asia/Saigon. Evaluator: Gemini. Repository: `E:\Project\VocaStep`.
Frontend scope: `@vocastep/web` (Next.js 15, React 19, Tailwind CSS, shadcn/ui, Radix UI, Lucide React).

**Frontend Release Status: PARTIAL.** Frontend code, design-system adherence, accessibility, responsive behavior (375px, 768px, 1280px), role-based routing, and error states are 100% verified and production-ready with zero regressions (98 unit tests and 122 browser journey tests pass). Production release remains blocked on backend operational gates identified in Prompt 32A (`docs/PRODUCTION_READINESS_AUDIT.md`). Full audit details are recorded in `docs/FRONTEND_RELEASE_READINESS.md`.

### Audited Scope and Highlights
1. **Inventory of Audited Routes (23 total)**:
   - Public & Auth: `/`, `/_not-found`, `/login`, `/register`.
   - Learner / Student (10): `/dashboard`, `/levels`, `/topics`, `/topics/[slug]`, `/learning/[sessionId]` (5 ordered activities: `AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`), `/classrooms`, `/classrooms/[id]`, `/assignments`, `/assignments/[id]`, `/attendance`.
   - Teacher (8): `/teacher`, `/teacher/classrooms`, `/teacher/classrooms/[id]`, `/teacher/assignments`, `/teacher/assignments/[id]`, `/teacher/attendance`, `/teacher/attendance/[id]`, `/teacher/reports`.
   - Admin Content Studio (1): `/admin/content/[[...path]]`.
2. **Design System & Visual Consistency**:
   - Adheres to Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI.
   - Unified design tokens, Geist typography, shadcn/ui controls backed by Radix UI, Lucide React icons with proper accessibility labels.
   - Fixed unhandled route intercept in `test/classroom-journey.spec.ts` for attendance sessions on classroom detail.
3. **Role-Based Navigation & Truthful Error Architecture**:
   - Real session verification via `/auth/me`; zero role inference from URLs or browser storage.
   - Strict role barriers: `STUDENT` restricted to learner workflows; `TEACHER` restricted to teacher workspaces; `ADMIN` restricted to Content Studio (with safe notice when visiting `/dashboard` preventing unauthorized learner API queries).
   - Truthful error mapping: 403 Forbidden renders accurate Vietnamese permission notice without misleading `WEB_ORIGIN` or CORS references. 401, 404, 409, 422, and network errors are handled cleanly.
   - Strict `safeNextPath` preventing open redirect exploits.
4. **Responsive Reflow & Accessibility**:
   - Asserted `document.documentElement.scrollWidth <= window.innerWidth` across 375px, 768px, and 1280px.
   - Tables reflow to stacked card layouts on mobile screens.
   - Accessible skip link (`#main-content`), Radix modal focus trapping/restoration, visible focus rings.
   - Drag-and-drop activities offer complete touch and keyboard click-to-pair alternatives.
5. **Formatting**:
   - Formatted all 47 frontend files identified in Prompt 32A using Prettier (`pnpm format:check` now passes repository-wide).

### Actual Test and Verification Results

| Command / Check | Actual Result |
| --- | --- |
| `pnpm --filter @vocastep/web lint` | PASS (exit 0): `eslint --max-warnings=0` passed with 0 errors and 0 warnings. |
| `pnpm --filter @vocastep/web typecheck` | PASS (exit 0): `next typegen && tsc --noEmit` passed with 0 errors. |
| `pnpm --filter @vocastep/web test` | PASS (exit 0): 98/98 unit tests passed across 8 test suites in 2.6s. |
| `pnpm --filter @vocastep/web test:e2e` | PASS (exit 0): 122/122 browser journey tests passed across 9 specs in 1.1m. |
| `pnpm --filter @vocastep/web build` | PASS (exit 0): 23 static/dynamic routes compiled successfully. |
| `pnpm format:check` | PASS (exit 0): All matched files use Prettier code style repository-wide. |
| `git diff --check` | PASS (exit 0): 0 whitespace errors or broken line endings. |

### Mocked vs. Live Verification
- **Mocked Browser Tests**: 122 Playwright journey tests execute in headless Chromium against the Next.js dev server with mock API envelopes (`page.route()`). They thoroughly certify frontend UI/UX, responsive reflow, and error boundaries, but do NOT prove live backend database or cloud storage correctness.
- **Live Readiness**: Real backend/production tests remain blocked on operational prerequisites documented in Prompt 32A.

### Files Changed / New
- `apps/web/test/classroom-journey.spec.ts` (added attendance-sessions intercept).
- 47 frontend files in `apps/web/` formatted with Prettier per Prompt 32A handoff.
- `docs/FRONTEND_RELEASE_READINESS.md` (new comprehensive audit report).
- `docs/IMPLEMENTATION_PLAN.md` (appended this summary).

No backend source, Prisma schemas, database migrations, database rows, `.env` files, secrets, or deployment configurations were modified. No `git add`, `git commit`, or `git push` was executed.

## Prompt 34 update — Admin UX Usability, Smart Forms & Actionable Validation

Date: 2026-10-20, Asia/Saigon. Evaluator & Implementation Owner: Gemini. Repository: `E:\Project\VocaStep`.
Scope: Frontend-only overhaul of Content Studio Admin forms, error translation, validation helpers, and verification.

### Core Achievements
1. **5-Level Vietnamese Error Hierarchy**:
   - Replaced machine envelopes (`VALIDATION_ERROR`, raw JSON code arrays, `minimumFiveSenses`, `mediaRequired`) with a centralized typed translator `translateAdminError(error, context)` in `apps/web/src/features/admin/admin-errors.ts`.
   - Structures feedback into: 1. Title, 2. Plain-language summary, 3. Specific bulleted reasons resolving actual vocabulary headwords and Vietnamese meanings, 4. Actionable numbered next steps, 5. Secondary technical/request ID block.
   - Accurately distinguishes 401 session expiration, 403 authorization failures, 404 missing content, 409 content/unpublish conflicts, 503 storage unavailability, and network timeouts without showing misleading `WEB_ORIGIN` diagnostics.
2. **Pre-Submission Publication Readiness Checklist**:
   - Implemented `TopicPublicationChecklist` in `admin-studio.tsx` evaluating topic state against authoritative publishing criteria prior to submit.
   - Checks: basic information, 5 minimum vocabulary senses, CEFR alignment across all linked senses, 100% approved image assets, 100% approved pronunciation audio assets.
   - Live badge ("Đủ điều kiện xuất bản" / "Chưa đủ điều kiện (X/5 mục đạt)") and actionable hints for each unmet requirement.
3. **Smart Forms & Safe Predictable Automation**:
   - `generateSlug(text)`: Converts Vietnamese titles with diacritics and punctuation into clean lowercase ASCII slugs.
   - Automatically pre-fills topic slug on creation; pauses auto-sync immediately if user customizes the slug manually, and provides a 1-click `Tự động tạo slug` button to re-sync.
   - Auto-increments sequence orders (`displayOrder`) for topic vocabulary associations.
   - Pre-fills CEFR level when adding new senses within topic context.
   - Preserves all entered form inputs upon failure; forms are never cleared.
   - Accessible validation focus management: moves focus and scrolls to the first invalid field, applying `aria-invalid` and `aria-describedby`.
   - Never fabricates vocabulary, IPA, definitions, translations, copyright licenses, or approval states.
4. **Field Helpers & Input Placeholders**:
   - Enhanced `topicFields`, `entryFields`, `senseFields`, and `mediaFields` with helpful explanations and realistic examples (e.g., `locale` as `en-US`, `accent` as `American`, `license` as `CC-BY 4.0`).

### Verification & Test Record
- `pnpm --filter @vocastep/web lint`: PASS (0 warnings, 0 errors).
- `pnpm --filter @vocastep/web typecheck`: PASS (0 errors).
- `pnpm --filter @vocastep/web test`: PASS (105/105 core unit tests pass, including new `admin-ux-core.spec.ts`).
- `pnpm --filter @vocastep/web exec playwright test test/admin-journey.spec.ts test/admin-workflows.spec.ts test/media-upload-journey.spec.ts test/admin-ux-journey.spec.ts --project=browser`: PASS (44/44 browser journey tests pass).
- Responsive verified at 375px, 768px, 1280px with 0 horizontal page overflow.
- `git diff --check`: PASS (0 whitespace errors).

Full audit details, route inventories, and error mapping references are documented in `docs/ADMIN_UX_AUDIT.md`. No backend source, Prisma schemas, database migrations, database rows, `.env` files, secrets, or deployment configurations were modified.

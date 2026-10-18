# Prompt 10 — Learning database verification

Verified on 2026-10-19 in `E:\Project\VocaStep`, starting from clean `main...origin/main`. This record supersedes the Prompt 09 NOT RUN boundary for the isolated MariaDB target only.

## Target and safety

Actual target: **127.0.0.1:3306 / vocastep_learning_engine_test / 10.4.32-MariaDB**. The local listener executable was `d:\xampp\mysql\bin\mysqld.exe`. A server connection with no selected schema returned port 3306 and `DATABASE() = NULL` before creation; the new schema did not exist. After creation, the explicit isolated connection returned the exact expected `DATABASE()`/version/port before deploy or tests.

The workflow privately reads approved credentials from `apps/api/.env` and changes only the URL database path in memory. No credentials appear in command arguments or this report. Prisma receives its isolated URL only through the child process environment; potentially private CLI output is captured/suppressed. Separate `VOCASTEP_LEARNING_TEST_CONFIRMED` and optional `VOCASTEP_LEARNING_TEST_DATABASE` settings require exact confirmation, non-production mode and a strict isolated-name allowlist. No `DATABASE_URL` or `DATABASE_URL_TEST` inherited from the shell can redirect this workflow.

Creation refuses every existing schema, including empty schemas of uncertain ownership, and suggests a unique suffix. Deploy/tests check known tables, complete SHA256-matching history and empty application tables. Every new fixture/fresh client verifies its actual selected database/version/port before writing. The target connection configuration stays immutable for that fixture; application code issues no `USE` statements. Test teardown deletes only IDs belonging to the random fixture namespace, in FK-safe order; post-run inspection proves all 13 application tables are empty. The isolated database and five migration-history rows are retained for inspection.

The existing `vocastep_dev` database was never selected or mutated by Prompt 10. Its two-account count is historical Prompt 09 evidence, not a new query/claim. Original XAMPP/Compose guards are unchanged. No reset, db push, drop, truncate, global cleanup, privilege change or server reconfiguration ran. See [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) for safe PowerShell invocation, unique-name selection and reuse.

## Migration/schema audit

Inspected `schema.prisma`, generator/config, `migration_lock.toml` and all five SQL files in order. Provider/lock remain `mysql`; Prisma CLI, client and MariaDB adapter remain 7.10.1. The generated CJS client is ignored and regenerated from the checked-in schema. The offline migration checker confirms all five artifacts and expression CHECKs match that schema.

| Migration | Reviewed effect and actual result |
| --- | --- |
| `20261018000000_auth_foundation` | Account/profile/refresh/audit tables, role/CEFR enums, normalized-email CHECK; applied successfully. |
| `20261018010000_refresh_rotation_family` | Nullable family column, backfill existing rows, then NOT NULL/index; applied successfully on the empty isolated chain. Existing-data backfill was reviewed, not separately simulated here. |
| `20261018020000_content_foundation` | Topic, entry, sense, membership and media tables; exact-sense CEFR, indexes and restricted/optional relations; applied successfully. |
| `20261018030000_editorial_review` | Entry status and media review metadata/index/FK; applied successfully. |
| `20261019000000_learning_engine` | Four Learning tables, seven FKs, retry/active uniqueness, JSON state and two CHECKs; applied successfully. |

Live metadata and constraint tests confirm:

- `LearningSession` is a learner/topic run with authoritative topic CEFR, snapshot and lifecycle; `LearningActivityAttempt` is a distinct numbered retry. `LearningQuestion` belongs to an attempt; `AnswerRecord` references both its question and attempt through a composite ownership FK plus its attempt FK. This agrees with ADR 0001 and the API; no contract conflict or runtime defect was found.
- Seven CEFR values and five ordered activity enum values exist. Nullable active keys, completed/result/telemetry fields match the schema. Multiple NULL active keys allow retained history; nonnull keys prohibit duplicate active state. Composite retry/question/answer unique indexes and history lookup indexes exist and violations are rejected.
- All seven Learning FKs use `ON DELETE RESTRICT`, `ON UPDATE CASCADE`. Real tests reject deletion of referenced topic/sense/attempt rows and a mismatched question/attempt answer; a question-ID update cascades to its answer. The service, rather than a cross-table SQL constraint, enforces workflow sequence, record ownership and CEFR/publication eligibility.
- The type/order and response counter 1–5 CHECKs exist and reject violations. MariaDB JSON uses LONGTEXT plus `JSON_VALID` checks; malformed JSON is rejected. Prisma round-trips prompt/key/snapshot JSON. Oracle MySQL uses native JSON, so MariaDB representation is not evidence of MySQL execution.
- All 11 Learning datetime columns have millisecond precision. The existing adapter sets timezone `Z`; SQL date formatting and Prisma UTC ISO values agree. `DATETIME(3)` has no stored timezone; Prisma manages `@updatedAt`, and server defaults use the UTC driver session. Storage/collation remains `utf8mb4_unicode_ci`; vocabulary/database uniqueness may be accent-insensitive, while answer scoring deliberately trims/lowercases only.
- Checks require an enforcing server version: MariaDB 10.4.32 was actually tested; older MySQL versions that ignore CHECK must not be treated as verified. DDL is not transactionally rolled back as a whole; a failed deploy must be inspected, never reset automatically. All five final history rows are finished, not rolled back, and match exact repository SQL checksums.

No schema/SQL change or forward migration was needed. Oracle MySQL 8.4 runtime, JSON/DDL/concurrency behavior remains **UNVERIFIED**. Docker/Compose MySQL was not started or tested in this task.

## Actual commands/results

All pnpm commands ran from the repository root except package-filtered commands, which run in the API workspace. DB commands used only the exact process-scoped confirmation documented above.

| Command/check | Final actual result |
| --- | --- |
| `git status --short --branch`; file/config/source/SQL inspection | Clean `main...origin/main` initially; user work preserved. |
| Listener executable and credential-private server probe | XAMPP path above; MariaDB 10.4.32, port 3306, no selected DB. |
| `pnpm --filter @vocastep/api exec jest --config test/jest-e2e.json --runInBand test/learning-database.e2e-spec.ts test/local-database.e2e-spec.ts` | PASS: 47 safety tests, including 23 new isolated-target checks; no DB access. |
| `pnpm db:learning-test:create` | PASS: created a previously absent isolated schema; confirmed exact connection target and emptiness. |
| Safety refusals: repeat create on the existing schema; status with confirmation removed | Expected exit 1 for each, with fixed safe guidance; no mutation. |
| `pnpm db:migrate:learning-test` | PASS: complete five-migration chain deployed; later repeat deploy PASS/idempotent. |
| `pnpm db:status:learning-test` | PASS before and after DB tests: five complete checksum-matching migrations, no failed history, all application tables empty. |
| `pnpm db:test:learning-test` | Final PASS: 29/29 tests, zero failures/skips; 7 Learning, 1 Learning metadata, 2 shared persistence, 5 auth, 4 content, 10 admin. Exact-fixture cleanup PASS. |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json` | PASS, including native-runner/tools TS sources. |
| `pnpm prisma:generate` | PASS: Prisma Client 7.10.1 generated from current schema. |
| `pnpm validate` | PASS: Prisma validate, offline five-migration consistency, formatting, lint, strict typechecks, 101 API unit + 256 API HTTP/safety + 16 web core tests, API/web production builds. |
| `git diff --check`, full changed-file/scope review, protected-file byte comparison | PASS; protected files unchanged and Git index untouched. |
| `pnpm install --frozen-lockfile` | NOT RUN: only scripts/test/docs changed; dependency/lockfile consistency did not require installation. |
| Browser regression | NOT RUN in Prompt 10: no shared frontend or API runtime behavior changed. Prior Prompt 09 Chromium results are historical only. |

Intermediate runs are not hidden: original 25 DB tests passed, then the 28-test expanded suite passed. Adding metadata produced one failed test because its new assertion mistakenly expected 13 rather than the actual 11 Learning datetime columns; corrected against the unchanged schema and reran all 29 successfully. Initial `pnpm validate` stopped at a redundant `await` on synchronous test-client construction; removed it and reran the complete pipeline successfully. No assertion was weakened to mask an application/migration defect.

An initial diff check flagged CRLF on newly added documentation lines. Existing document bytes were preserved and only new lines normalized to LF; the final diff check and formatting check passed.

## Learning DB coverage

The seven scenarios exercise exact persisted/shuffled questions through all five activities, stable resume, complete and duplicate submit, no pre-submit correctness/key disclosure, authoritative identity/topic level, first-response scores, corrections, numbered retries and frozen initial total, plus persisted response/retry history through independent Prisma pools and Nest applications. Real foreign authenticated learners receive 404 for session/attempt read and start/answer/submit/abandon writes; foreign-question batches persist no partial answers. Draft/mismatched-level/unsuitable published content is rejected before creating a run. Published synthetic content is authored/reviewed through the actual Admin API only within isolated fixtures; no public content is seeded into shared databases or fetched remotely.

Other scenarios exercise illegal activity skips, concurrent create/start/answer/submit, active-state uniqueness, incomplete submit, stale-content recovery, idempotent abandon, rejected writes after abandonment, explicit transaction rollback and database unique/FK/CHECK/JSON/UTC behavior. Post-run empty-table and migration-checksum inspection verifies teardown without global deletion.

## Changed files and reasons

| File | Reason |
| --- | --- |
| `package.json` | Four explicit root isolated-workflow script aliases. |
| `apps/api/package.json` | Matching API scripts; dependency versions unchanged. |
| `apps/api/test/learning-db-tools.ts` | Separate fail-closed create/deploy/status/test orchestration, private CLI environment and post-test cleanup inspection. |
| `apps/api/test/support/learning-test-database.ts` | Name/source URL/runtime identity guards; private source parsing. |
| `apps/api/test/support/database-client.ts` | Explicit isolated mode and verified fixture-client factory; existing guards preserved. |
| `apps/api/test/learning-database.e2e-spec.ts` | Offline guard/credential-redaction/server-identity tests. |
| `apps/api/test/learning.db-spec.ts` | Fresh-client, ownership, eligibility, scoring/retry and constraint coverage. |
| `apps/api/test/learning-schema.db-spec.ts` | Live metadata checks for Learning enums, columns, precision, JSON, indexes, unique constraints and FK rules. |
| `apps/api/test/run-db.ts` | Register metadata test in existing native runner. |
| `apps/api/test/support/admin-fixture.ts` | Verify isolated identity before each admin/Learning fixture writes. |
| `apps/api/test/auth.db-spec.ts` | Use verified fixture-client factory. |
| `apps/api/test/content.db-spec.ts` | Use verified fixture-client factory. |
| `apps/api/test/persistence.db-spec.ts` | Use verified fixture-client factory. |
| `docs/LOCAL_DATABASE.md` | New safe isolated commands, unique-name/reuse guidance and current result. |
| `docs/IMPLEMENTATION_PLAN.md` | Record completion of the Prompt 09 MariaDB verification prerequisite. |
| `docs/DATABASE.md` | Add current isolation/schema result boundary. |
| `docs/TESTING_DEPLOYMENT.md` | Add current validation/test counts and execution limits. |
| `docs/LEARNING_API.md` | Link verified persistence evidence without changing contract. |
| `README.md` | Point to current isolated workflow and verification record. |
| `docs/LEARNING_DATABASE_VERIFICATION.md` | This audit, evidence, changed-file inventory and preservation report. |

Protected scope: all existing `.env*` files and all five historical migration SQL files were SHA256-compared before/after and preserved byte-for-byte. Prisma schema/config, runtime source, frontend, lockfile, package versions, CI/deployment, original DB guards, Git remotes/branch/index were unchanged. No stage, commit or push ran. Generated ignored client/build artifacts were refreshed by validation. The only database writes were creation/migrations and exact test fixtures/teardown in the new isolated schema.

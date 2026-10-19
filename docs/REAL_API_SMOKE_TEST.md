# Prompt 13 — Real API integration smoke test

Verified on 2026-10-19 in `E:\Project\VocaStep` from `main...origin/main`.

The smoke run used the existing local API at `http://localhost:3001/api/v1` for read-only checks and a separately launched API at `http://localhost:3111/api/v1` for writes. A temporary blank browser origin at `http://localhost:3112` exercised credentialed HTTP; it was not the VocaStep UI. Both smoke ports are checked for availability before startup. The write target was `vocastep_learning_engine_test` on XAMPP MariaDB **10.4.32**, port 3306. The target name, server identity, five migration checksums and empty application tables were verified before and after the run. No credentials, tokens, raw cookies, passwords or connection strings were written to output or documentation.

## Commands and outcomes

| Command/check | Result |
|---|---|
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/real-api-smoke.ts` with exact process-scoped isolated confirmation | PASS: 7 read-only API checks, 4 existing-draft detail/preview concealment checks, 10 isolated auth/authorization checks, 5 real Chromium cookie/CORS checks; cleanup and post-run empty-schema/checksum inspection PASS |
| `node apps/web/test/real-api-read-smoke.cjs` | PASS: 13 checks through the actual typed frontend API client against `http://localhost:3001/api/v1`; no mocks or writes |
| `pnpm --filter @vocastep/web test:e2e` | PASS after the narrow harness fix: 29/29 Chromium tests, including 18 mocked Learning journeys and responsive 375/768/1280 checks. These are mocked/in-memory Learning tests, not database-backed real learning E2E. |
| `pnpm validate` | PASS: Prisma validation and five-migration checker, formatting, lint, strict typecheck, 101 API unit tests, 256 API HTTP/safety tests, 27 web core tests and both production builds |
| `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json`, scoped ESLint and `pnpm format:check` | PASS after final smoke-harness additions |
| `git diff --check`, protected-scope/index and private environment hash review | PASS; only the five files listed below changed; `.env` hash unchanged and index untouched |

The first two browser-suite attempts each showed one existing disabled-auth proxy failure (`route.fulfill: Fetch response has been disposed`) with 28/29 tests passing. The test proxy now materializes status, headers and body before `route.fulfill`; the complete rerun passed 29/29. This is a test-harness compatibility fix only.

The initial validation stopped at two unnecessary type assertions in the new smoke harness; removing them allowed the complete pipeline to pass. A first inline DB probe was refused before startup/writes because it did not select the isolated schema; the final harness reuses `verifiedTestDatabaseService` and the exact runtime-identity guard. An initial optional frontend-client probe failed without useful safe diagnostics; rerunning against the explicitly pinned loopback base passed, and the saved probe always pins that base. These intermediate failures are not counted as final passes.

To rerun the write-capable probe from repository root in PowerShell, use the existing built API and installed Chromium:

```powershell
$env:VOCASTEP_LEARNING_TEST_CONFIRMED = 'vocastep_learning_engine_test'
pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/real-api-smoke.ts
Remove-Item Env:VOCASTEP_LEARNING_TEST_CONFIRMED
node apps/web/test/real-api-read-smoke.cjs
```

Confirmation is process-scoped. The probe refuses production, another/missing name confirmation, nonlocal source configuration, an unexpected live engine/schema, dirty migration history/application tables, occupied smoke ports or an implicit root `.env`. It never creates/migrates/resets a schema. Existing user-managed web/API servers stay running; only the probe's API, blank HTTP server and Chromium instance are stopped.

## Real API coverage

The local read-only API returned the expected health envelope, explicit credentialed CORS headers, all seven ordered CEFR levels, an empty A1 topic page, validation 400, anonymous 401 and missing-topic 404. The typed web client validated the same response envelopes, pagination metadata and safe error codes.

The isolated auth flow registered a unique STUDENT, rejected an untrusted Origin and wrong password, logged in, verified `/auth/me`, rotated refresh, rejected replay, enforced STUDENT access denial on an admin route, logged out and rejected refresh after logout. Cookie checks confirmed `HttpOnly`, `Path=/api/v1/auth`, `SameSite=Lax` and local non-Secure behavior. A real Chromium page confirmed credentialed CORS, browser-hidden HttpOnly cookies, rotation and logout revocation. The access JWT behavior after logout was not incorrectly asserted; the API contract only revokes the refresh family.

## Content readiness and blocker

Read-only readiness found **2 existing DRAFT topics, 0 PUBLISHED topics and 0 APPROVED media assets**. Both draft detail and preview routes returned 404 (4 checks). No draft was promoted, no media was fabricated or approved, and no seed/admin/content write was performed. Therefore the database-backed learning flow is explicitly **BLOCKED**: five activity create/answer/submit/results, retry/initial-score history, resume, cross-learner ownership and real VocaStep browser-to-API learning E2E at 375/768/1280 are **NOT RUN** in this task. An authorized editor/maintainer must supply a published topic with at least five distinct same-level published senses, reviewed/licensed images and audio, and approved source/license/reviewer metadata. Assets must additionally satisfy Learning's opaque-URL/uniqueness rules. Reachability and MIME checks are NOT RUN because there are no media assets to inspect. Existing `vocastep_dev` data was only read through qualified SELECTs and public API calls; it was not changed.

The mocked browser suite remains useful regression evidence, but it is labeled mocked/in-memory and does not unblock the real learning journey. Oracle MySQL 8.4 and production-domain cookie behavior remain unverified.

## Files changed for Prompt 13

- `apps/api/test/real-api-smoke.ts` — fail-closed local/isolated API and auth smoke runner with cleanup.
- `apps/web/test/real-api-read-smoke.cjs` — typed frontend client read/error smoke runner.
- `apps/web/test/journey.spec.ts` — Playwright response-materialization fix for the existing disabled-auth proxy regression test.
- `docs/REAL_API_SMOKE_TEST.md` and the Prompt 13 entry in `docs/IMPLEMENTATION_PLAN.md`.

No application feature, Prisma schema/migration, package manifest/lockfile, `.env`, CI/deployment setting, publication/media record or user-owned shared record was changed.

Each successful auth run created exactly one unique STUDENT learner in the isolated schema, with one profile and refresh-session family records. Exact-email-to-ID recovery and a transaction remove only that run's identity/profile/refresh records, including when a registration response is lost. Post-run inspection confirms all 13 application tables empty and five migration rows retained; no fixture was retained. No default/admin account was created. `pnpm install`, database migration/seed/full synthetic Learning DB suite and production deployment were NOT RUN. The historical Prompt 10 MariaDB 29/29 is not a new result. No stage, commit, push, remote or history change occurred.

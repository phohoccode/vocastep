# Testing, Configuration and Deployment

## Current release gate (Prompt 32A, 2026-10-20)

[PRODUCTION_READINESS_AUDIT.md](./PRODUCTION_READINESS_AUDIT.md) is the current
evidence-based release assessment; older prompt results below are historical.
Database-backed Prisma CLI operations now require an exact local preflight marker
set by the existing verified runners, and refuse production/remote/unapproved
targets and destructive command forms. `prisma:status` delegates to the explicit
disposable database workflow. See [LOCAL_DATABASE.md](./LOCAL_DATABASE.md).
Earlier direct `prisma migrate dev/deploy` instructions in this document describe
the general migration lifecycle, not a bypass of the current local safety gate.
No production migration runner, backup/restore drill or release approval is
provided by this audit; release remains blocked until those are reviewed.


## Media lifecycle checks (Prompt 19)

Use the implemented `MEDIA_STORAGE_*` contract in [MEDIA_STORAGE.md](./MEDIA_STORAGE.md); the earlier generic storage names have been reconciled below. No real `.env` is changed by tests.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm prisma:validate
pnpm prisma:generate
pnpm prisma:check-migration
pnpm --filter @vocastep/api test -- --testPathPatterns=media
pnpm --filter @vocastep/api test:e2e -- --testPathPatterns=media
pnpm --filter @vocastep/web test
pnpm --filter @vocastep/web test:e2e
pnpm validate
git diff --check
```

The root `validate` already runs all API unit/HTTP tests, web core tests and both builds; targeted commands are useful during diagnosis. Browser tests build against isolated ports 3100–3102 and stop their servers; run final `validate` afterward to restore the ordinary web build. Admin/storage network interception and Learning's in-memory repository remain distinct from real API/DB/R2 evidence.

For existing, safely migrated isolated MariaDB targets, use the unchanged exact `VOCASTEP_LEARNING_TEST_DATABASE`/`VOCASTEP_LEARNING_TEST_CONFIRMED` guards described in [LOCAL_DATABASE.md](./LOCAL_DATABASE.md), then `pnpm db:status:learning-test` and `pnpm db:test:learning-test --media-only`. The optional subset runs only `media.db-spec.ts`, retaining all original identity, six-migration checksum, empty-table preflight and postflight checks. It uses temporary STUDENT service principals and real Prisma with fake storage; it does not create ADMIN accounts. Full auth/admin/Learning DB regression suites create temporary Admin principals and were not rerun under Prompt 19's no-Admin-creation constraint. Do not migrate, seed or point this runner at populated dev just to obtain a passing test.

`pnpm media:smoke:r2` is a separate opt-in storage-only check, excluded from default validation and CI. Require an explicit process `MEDIA_STORAGE_REAL_SMOKE=true`, a separately configured `MEDIA_STORAGE_SMOKE_PREFIX`, the existing private S3 configuration, a private test bucket/scope, `auto` region and a plausible account-shaped R2 endpoint. [MEDIA_STORAGE.md](./MEDIA_STORAGE.md) gives the safe setup and cleanup procedure. Missing configuration is **BLOCKED**, exits nonzero and sends no storage request; never count that as PASS. The smoke signs/uploads one synthetic fixture, checks HEAD/unsigned denial/signed bytes, and deletes only its in-memory exact key in `finally`, confirming HEAD 404. It never touches Prisma, accounts or editorial data; all output is sanitized. A PASS does not establish browser CORS or full real Admin integration. Browser CORS, live approval and production topology require separate authorized verification.

## 1. Test strategy

### Backend

- Unit-test answer normalization, scoring, activity sequencing, recommendation rules and role/resource access checks.
- Integration-test Prisma operations against a disposable test database or isolated test schema.
- Test duplicate submissions and retries, including concurrent requests where relevant.
- Test that one learner/teacher cannot access another learner's protected data without permission.

### Frontend

- Component-test keyboard/touch accessible matching, Fill-in validation and Dictation submission states.
- Test loading, empty, network-error, retry and successful result states.
- End-to-end test the major journey: sign in → choose B1 → open a topic → complete all five activities → view results.
- End-to-end test teacher flow: create/open class → assign topic → mark attendance → review report.

## 2. Environment variables

Maintain `.env.example` files with placeholders only. Exact variable names should match the implementation.

Backend example categories:

```dotenv
NODE_ENV=development
PORT=3001
DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/vocastep"
WEB_ORIGIN="http://localhost:3000"
JWT_ACCESS_SECRET="replace-with-a-long-random-secret"
JWT_ACCESS_TTL="15m"
JWT_REFRESH_SECRET="replace-with-another-long-random-secret"
JWT_REFRESH_TTL="7d"
COOKIE_DOMAIN=
MEDIA_STORAGE_PROVIDER=disabled
MEDIA_STORAGE_ENDPOINT=
MEDIA_STORAGE_REGION=
MEDIA_STORAGE_BUCKET=
MEDIA_STORAGE_ACCESS_KEY_ID=
MEDIA_STORAGE_SECRET_ACCESS_KEY=
MEDIA_PUBLIC_BASE_URL=
```

Frontend example:

```dotenv
NEXT_PUBLIC_API_BASE_URL="http://localhost:3001/api/v1"
```

The values above are examples, not production-ready credentials. Generate unique secrets outside source control. Do not prefix private secrets with `NEXT_PUBLIC_`.

## 3. Local development

Suggested setup order:

1. Install the Node.js LTS version supported by the chosen package versions and enable pnpm.
2. Create the monorepo workspace and scaffold `apps/web` and `apps/api`.
3. Start MySQL locally through a dedicated local database or a development container.
4. Configure local `.env` files from `.env.example`.
5. Generate the Prisma client and run development migrations.
6. Seed non-sensitive demo levels/topics/vocabulary.
7. Start API and web app separately.
8. Run type-check, lint and tests before pushing changes.

Do not place real student data or production credentials in seed files.

## 4. Database migration policy

- Local development: create migrations with `prisma migrate dev` and inspect generated SQL.
- CI/production deploy: apply committed migrations using `prisma migrate deploy`.
- Do not use `prisma db push` to modify production schema.
- Back up production before risky migrations and verify rollback/recovery options.
- Seed baseline CEFR metadata through an idempotent seed process; content seeds should also be idempotent.

## 5. Production deployment

- Deploy web and API as separate services from the monorepo.
- Set production environment variables in the host's secret configuration, not in git.
- Use managed MySQL with network access limited to the API host when possible.
- Use object storage for uploaded images/audio.
- Enforce HTTPS and explicit CORS/cookie settings.
- Apply database migrations in a controlled release step before running application code that depends on the new schema.
- Configure automated database backups and periodically test restoring one.
- Add health/readiness endpoints and structured logs with request IDs.
- Configure error monitoring and basic uptime checks when the project is deployed for real users.

### Google TTS credentials

`MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE` is a filesystem path inside the running
API environment. The backend reads this file at runtime; a local Windows path
does not identify a file on the production server.

- Local: keep the JSON in Git-ignored `apps/api/secrets/` and set
  `MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE=./secrets/google-service-account.json`.
  Relative paths resolve from the process working directory. The API's pnpm
  scripts run from `apps/api`.
- Production: provision the service-account JSON through the host's secret-file
  facility or a read-only mount accessible to the API process. Set the variable
  in the host environment to that runtime path, for example
  `MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE=/run/secrets/google-service-account.json`.
  This is an example mount location, not a file created by the application.
- Set `MEDIA_ENRICHMENT_GOOGLE_PROJECT` to the JSON's `project_id`, enable Cloud
  Text-to-Speech API for that project, and supply the existing terms-review
  settings before enabling the provider. Restart the API after configuration changes.

Keep the JSON out of the repository, frontend, build artifacts and container
images. Git ignore rules do not exclude files from a container build context;
if adding a container build, exclude `.env` files and `apps/api/secrets/` there
as well. Deployment must supply its own credentials rather than copying local
`.env` files. The current provider requires a readable JSON file; a host that
only supports secret environment values must materialize it privately before
starting the API, or use a provider implementation adapted to that host.

## 6. Release checklist

- [ ] Lint, type-check and tests pass.
- [ ] Production build succeeds for web and API.
- [ ] Migration has been reviewed and tested against a clean database.
- [ ] `.env.example` is up to date and contains no real secrets.
- [ ] Roles and ownership checks were tested.
- [ ] Cookie/CORS/HTTPS behaviour was tested in the deployment domain layout.
- [ ] Upload limits and media permissions are configured.
- [ ] Backup and recovery plan exists.
- [ ] No test accounts or debug endpoints expose production data.

## 7. Prompt 03 checks without MySQL

From the workspace root:

```sh
pnpm install --frozen-lockfile
pnpm prisma:validate
pnpm prisma:generate
pnpm prisma:check-migration
pnpm validate
```

Normal validation/CI uses no DB or credentials. API build/typecheck/test/dev scripts generate the ignored Prisma client first, so a clean checkout works without committed generated files. `pnpm validate` also validates the schema and checks initial migration SQL before the original format/lint/typecheck/test/build checks. The existing GitHub workflow invokes this same validation; no production secret or MySQL CI service was added.

`prisma.config.ts` loads API-local environment files when supplied. Prisma 7's schema-diff engine requires datasource metadata even for an offline diff, so absent configuration uses a credential-free loopback placeholder only for explicitly offline commands (validate/generate/format/help and empty-to-schema diff). Database-backed commands fail without explicit `DATABASE_URL`; `pnpm prisma:status` also guards against missing configuration. The runtime service has no fallback URL. Do not run migration commands until the target is verified as a dedicated local database; none were applied during Prompt 03.

After verifying a clean, dedicated local MySQL 8 database and setting its URL outside source control, the API package exposes `pnpm prisma:status`; use the installed CLI's `prisma migrate deploy` through the API package to apply the reviewed artifact locally. Test it on a disposable fresh database and repeat the status/read checks. Future schema work uses `prisma migrate dev` only on a safe local development target. This is a documented future verification procedure, not a claim those DB checks already ran.

HTTP tests use test-only fixture controllers to exercise success/meta/204, DTO transform/rejection, malformed JSON, common statuses, secret redaction, correlation IDs and Swagger. The fixtures are never registered in production and do not create product APIs. Unit tests cover safe environment configuration, hostile request-ID shapes and lazy Prisma lifecycle without connecting.

Swagger configuration: `SWAGGER_ENABLED=true` or `false` (other values fail validation), default true for development/test and false for production. Avoid copying development's explicit `true` into production by accident. `DATABASE_URL` is optional for process liveness; `.env.example` uses only `USER:PASSWORD` on loopback as placeholders. No future JWT/storage secrets are required by foundation checks.


## 8. Opt-in local DB integration checks (Prompt 04)

Follow [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) for the pinned MySQL 8.4.7 localhost-only Compose service or a user-provided disposable MySQL instance. Generate the Prisma client, then use root `pnpm db:migrate`, `pnpm db:status`, `pnpm db:test`. These use the distinct explicitly supplied `DATABASE_URL_TEST` plus `VOCASTEP_DB_TEST_DISPOSABLE=vocastep_local_test`; they reject unsafe targets before connection and never fall back to an existing API URL. `.env.mysql.example` contains empty Compose credential fields; API example DB URLs are commented placeholders so copying the example still permits offline health.

The DB suite verifies catalog metadata, connectivity, User/profile persistence, UTC and constraints, with cleanup restricted to random IDs from that run in `finally`. Missing config and real failures exit nonzero. Default Jest unit/HTTP tests include offline safety-guard/redaction tests; DB tests use a separate config/pattern and are excluded from normal validation/CI. No database CI service was added.

Live migration deployment/status and DB tests remain BLOCKED/NOT RUN on this machine: Docker CLI/Compose exist but Engine is stopped; final inventory detected an existing XAMPP `mysqld` listener on 3306 whose database contents/ownership were not verified, so it was not used. Neither DB URL is supplied in the process environment. An API-local `.env` found in the final inventory was preserved; its values were not printed and its database was not used or assumed safe. Complete dedicated-target verification before DB-dependent authentication. No real env or secrets were created, and no migration SQL was changed by Prompt 04.

## 9. Prompt 05 authentication and authorized XAMPP checks

The preceding Prompt 04 notes are historical. Prompt 05 explicitly authorized XAMPP, so its existing `.env` target was safely parsed, server version confirmed as MariaDB 10.4.32 and `vocastep_dev` proved empty before deploying the initial and forward-family migrations. Status and DB tests passed. No `.env` content was changed or printed and no global users/unrelated schemas were modified. MySQL 8.4 execution is still NOT RUN.

Run root `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, `pnpm db:test:xampp` with `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev` explicitly set. They reuse the existing local URL only after the XAMPP-specific guard and still refuse unexplained/populated migration targets. The original stricter Compose-mode commands remain available. [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) gives the safety gates and official Prisma v7 compatibility source.

DB tests now use Node's built-in runner via ts-node, because real Prisma/driver calls failed in Jest VM despite successful Node calls. This replaces the old DB Jest config. Offline Jest suites remain unchanged in category and continue to run without DB or auth secrets. DB suites include real Nest HTTP auth/Prisma operations and exact-record finally cleanup. Missing explicit DB configuration fails; it never silently skips a test. Auth settings and test JWT secrets are ephemeral in memory; no default credential is seeded.

Auth scope, cookie/Origin/CORS/rate settings and all configuration names are defined in [AUTH_API.md](./AUTH_API.md) and the API `.env.example`. The example's earlier JWT-refresh-secret/COOKIE_DOMAIN categories are future design examples, not required variables; implemented refresh tokens are opaque hashed values and cookies omit Domain. Production uses Secure/Lax cookies with a same-site topology and HTTPS origin. A production multi-replica deployment still needs an appropriate shared/gateway rate-limit policy and actual MySQL verification; this prompt does not provision them.


## 10. Content/CEFR verification (Prompt 06)

Use root `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration`, then `pnpm validate`. Do not run two scripts that regenerate the Prisma client at once: Windows file locking can fail generation and invalidate concurrent lint/type checks. Offline suites cover the seven ordered target bands, media/level policy, DB-independent catalogue response, DTO failures, envelopes/request IDs, errors and Swagger schemas.

With the explicit XAMPP guard, `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, `pnpm db:test:xampp` verify the known schema/history and content publication, exact-level filtering, literal search/pagination, exact sense order/media, unique/FK constraints and idempotent seed preservation. `pnpm db:seed:xampp` creates DRAFT illustrative A1/B1 content without users or real media; repeat runs preserve edits. XAMPP now permits existing project content while retaining empty auth-table checks and full migration checksums; the Compose disposable workflow still requires empty application tables. See LOCAL_DATABASE.md. No CI service/secrets or production deployment changes were made. MariaDB verification does not establish Oracle MySQL 8.4 runtime compatibility.


## 11. Admin content verification (Prompt 07)

Run `pnpm prisma:generate`, `pnpm prisma:check-migration`, and root `pnpm validate`. Existing offline HTTP tests now also cover all 23 protected admin operations for anonymous, STUDENT and TEACHER principals, a test-only ADMIN, forged role claims, feature-flag behavior, trusted-Origin writes, DTO mass assignment, nullable attachments and protected Swagger. Publication policy unit tests cover distinct senses/order, exact level, archived content, required approved image/audio, cover validation and metadata errors.

After the explicit XAMPP guard, use `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, `pnpm db:test:xampp`. The additive editorial-review migration does not rewrite historical SQL. DB tests cover real identity/role checks, complete publish/unpublish/republish behavior, editor/shared dependency protection, transactional audit rollback and concurrent publication versus media revocation. Fixtures use unique namespaces and collect exact IDs; cleanup includes only their associations/content/audits/users. Seed content is preserved and remains DRAFT. No broad deletes, reset, db push, default credentials or remote target are used.

After production build, the existing root-filter command `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/runtime-smoke.ts` uses the explicit XAMPP guard and ephemeral in-memory auth secrets to verify built health/static CEFR, disabled-auth behavior, ADMIN authorization, a hidden draft and blocked incomplete publication, real auth round trip and Swagger. It cleans only its own fixture IDs and stops its child processes. For a real manual admin smoke, provide private local auth configuration and an independently provisioned ADMIN identity; do not enable auth by committing/changing .env as part of a feature task. MariaDB evidence remains distinct from unrun Oracle MySQL 8.4 runtime compatibility.


## Prompt 09 learning verification boundary

Learning unit/HTTP tests run in the existing offline Jest scripts: `pnpm --filter @vocastep/api test`, `pnpm --filter @vocastep/api test:e2e`; root `pnpm validate` also runs frontend core tests and both builds. No new dependency or env setting is required. Test adapters implement storage only; actual LearningService, generation, serializers, auth/Origin/role guards and global DTO validation run in the HTTP suite. Recursive assertions inspect pre-submit responses, receipts and safe errors for hidden fields/lexical leakage.

Four native-runner learning DB scenarios are registered in test/run-db.ts for exact question/score/history/UTC persistence, concurrent create/start/answers/submit, ownership/stale-content recovery and transaction/FK constraints. They use isolated ADMIN-authored synthetic fixtures, opaque distinct test media names and exact fixture-user-ID cleanup in dependency order. Test-only media URLs are never created for production content or fetched remotely.

Current guarded XAMPP migrate/status/test commands failed prerequisites. Read-only inspection confirmed the intended MariaDB10.4.32 vocastep_dev with four historical migrations and two existing users; deploy refused existing records, and tests require the unapplied fifth migration. No learning DB scenario executed and no fixture/account/schema was changed. Preserve existing users and guard checks; safe target preparation is a separate prerequisite. Offline passing tests do not prove MariaDB concurrency/DDL or Oracle MySQL8.4 compatibility.

## Prompt 10 isolated verification result

The separate workflow in [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) now verifies `127.0.0.1:3306/vocastep_learning_engine_test` on XAMPP MariaDB 10.4.32. Create, five-migration deploy, idempotent repeat deploy and status passed. The native runner passed 29/29 DB tests (seven Learning scenarios, one Learning metadata, 21 shared regression tests); post-test inspection confirms exact-fixture cleanup and all application tables empty. No shared API/frontend behavior changed; browser regression was not rerun in this prompt.

`pnpm validate` passed: Prisma validate/SQL consistency, format/lint/strict typechecks, 101 API unit + 256 API HTTP/safety + 16 web core tests, both production builds. Prisma generate and the DB tsconfig check also passed. No package installation was needed. Oracle MySQL 8.4 remains unverified; no production/deployment setting was changed. Full audit, intermediate failures/corrections and file inventory: [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md).

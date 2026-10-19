# Disposable local MySQL verification

## Prompt 10: isolated Learning database

Use this separate workflow from the workspace root in PowerShell. It privately reuses credentials from the existing API `.env`, overriding only the database name in memory. It never connects to the configured `vocastep_dev` database. Original XAMPP/Compose commands and guards remain unchanged.

```powershell
$env:VOCASTEP_LEARNING_TEST_CONFIRMED = 'vocastep_learning_engine_test'
# Create only a NEW target; stop if any command fails.
pnpm db:learning-test:create
pnpm db:migrate:learning-test
pnpm db:status:learning-test
pnpm db:test:learning-test
```

Commands require non-production mode, a source URL on `localhost`/`127.0.0.1:3306/vocastep_dev` without URL options, and exact name confirmation. Only `vocastep_learning_engine_test` or that name plus `_` and 12 lowercase hexadecimal characters is accepted. Create connects without a selected database, verifies MariaDB `10.4.32`/port 3306 and `DATABASE() IS NULL`, inspects the proposed schema read-only, and refuses ANY existing schema, even empty, since ownership is unproven. It never drops or resets a schema. Choose a new name if create refuses:

```powershell
$suffix = [guid]::NewGuid().ToString('N').Substring(0, 12)
$env:VOCASTEP_LEARNING_TEST_DATABASE = 'vocastep_learning_engine_test_' + $suffix
$env:VOCASTEP_LEARNING_TEST_CONFIRMED = $env:VOCASTEP_LEARNING_TEST_DATABASE
```

Then run the four commands. For a target already created by this workflow and known to belong to this task, rerun migrate/status/test directly; do not rerun create. Never use `vocastep_dev`, grant privileges, or alter server authentication to resolve a failure. Missing permissions/readiness block that step. Credentials stay out of arguments/output; private Prisma CLI output is suppressed. Remove process-only confirmation afterward with `Remove-Item Env:VOCASTEP_LEARNING_TEST_CONFIRMED` (and `Env:VOCASTEP_LEARNING_TEST_DATABASE` if set).

Before deploy, test execution and every new fixture/client, the workflow verifies the allowlisted host/port/name plus actual `VERSION()`, `@@port`, and `DATABASE()`. Schema/history/checksum and empty-record guards run before deploy/tests; afterward all application tables must again be empty. Cleanup targets only random fixture IDs in FK-safe order. No `.env` is written and no API server needs manual startup.

Prompt 10 actually created `127.0.0.1:3306/vocastep_learning_engine_test` on XAMPP MariaDB `10.4.32`. Five migrations deployed, repeat deploy was idempotent, status passed, and 29/29 DB tests passed, including seven Learning scenarios and live schema metadata. The isolated database is retained with schema/migration history and no application rows. See [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md) for full evidence. Oracle MySQL 8.4 remains unverified.

## Prompt 06 content migration and seed

The guarded XAMPP workflow now allowlists the five content tables and the reviewed `20261018020000_content_foundation` migration. It preserves seeded content and refuses unexplained tables, migration history/checksum drift, nonlocal targets, or existing auth records. With `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev`, run `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, and `pnpm db:test:xampp`; seed illustrative DRAFT records with `pnpm db:seed:xampp`. The seed command creates no users/media credentials, skips an existing stable slug and leaves editor changes intact on repeat. DB tests use unique namespaces and exact-ID cleanup; they do not truncate content tables. Results here are MariaDB 10.4.32 only; MySQL 8.4 remains a separate unrun compatibility target.

Prompt 07 extends the known history allowlist with `20261018030000_editorial_review`. It adds only the entry lifecycle and media review columns/FK/index; the guarded migration/status commands still refuse unknown history/checksum drift and preserve existing content. The DB suite now includes isolated ADMIN fixtures with exact cleanup, role checks, publication gate, audit rollback, shared dependency protection and concurrent publish/revoke invariants. No seed admin or real credentials are created.

## Current execution status (Prompt 05)

XAMPP MariaDB is now explicitly authorized for local development. The existing API `.env` was parsed privately and already targeted loopback port 3306 / `vocastep_dev`; it was not changed. A read-only probe confirmed server **10.4.32-MariaDB**, selected schema `vocastep_dev`, and an empty table list before first deployment. Both migration artifacts were subsequently deployed with `prisma migrate deploy`, migration status and persistence/auth DB suites passed. No system/other-project database or global account was modified. No credentials or full connection URL were printed. Oracle MySQL 8.4 execution remains NOT RUN because Docker Engine is unavailable.

Prisma's [v7 MySQL/MariaDB connector documentation](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/mysql) lists self-hosted MariaDB 10.0+ with the `mysql` provider and Prisma Migrate support. MariaDB 10.4 accepts the existing enums, indexes, DATETIME(3), JSON and normalized-email expression CHECK. CHECK/unique/FK enforcement and UTC round-trips were verified, rather than inferred from successful DDL. Windows lower-case table storage is handled in catalog name comparisons without changing model/table/constraint definitions. No CHECK was removed or weakened.

From root, explicitly set `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev` in the command process environment, then:

```sh
pnpm prisma:generate
pnpm db:migrate:xampp
pnpm db:status:xampp
pnpm db:test:xampp
```

The XAMPP mode reads only the existing API `.env` URL, rejects a remote/ambiguous host, non-3306 port, another database, production mode or URL options/fragments, and never guesses credentials. Its restriction to `vocastep_dev` is separate from the stricter disposable Compose mode; no existing guard was silently disabled. If the existing URL needs connection options or a different schema, review the target privately first rather than bypassing the guard. Migration deploy refuses unexplained tables/history/checksum drift and existing auth records. XAMPP content may remain after seed/editor changes; Compose still requires empty application tables. DB tests require the complete known migrated schema and clean only their own unique test records. Do not run two DB test jobs against the same database at once.

The local credentials provided by the developer were reused without printing or changing them. Their privilege/password configuration is not endorsed for production; no DB account was created/reconfigured. Both XAMPP and Compose operations stay local; production provisioning remains out of scope. For a fresh dedicated database absent from the server, the owner can create only `vocastep_dev` with utf8mb4/utf8mb4_unicode_ci using their private local credentials, verify it empty, and run the same guarded deploy workflow; never reuse a populated/unexplained schema.

DB suites now use Node's native test runner through ts-node (`test/run-db.ts`), while offline unit/HTTP suites remain Jest. Prisma/native driver operations failed in Jest VM but equivalent calls succeeded in Node; the runner change fixed the issue without changing Prisma versions or DB constraints. Native DB test failures retain bounded stage/code diagnostics and suppress driver messages. The previous `jest-db.json` was replaced by this actual runner, not left as a misleading unused entry point. See [AUTH_API.md](./AUTH_API.md) for identity behavior and test scope.

## Historical execution status (Prompt 04, 2026-10-18)

Docker CLI 29.1.3 and Compose v5.0.0-desktop.1 are installed on the inspected Windows machine. The desktop-linux Engine pipe is absent and `com.docker.service` is stopped. Initial command/service/port checks found no MySQL target; a final listener inventory detected `mysqld` from `D:\xampp\mysql\bin\mysqld.exe` on `[::]:3306`. This existing XAMPP instance has unknown database contents/ownership and was not connected to, stopped, or modified. Port 3307 remained unused. Neither `DATABASE_URL` nor `DATABASE_URL_TEST` is configured in the command process environment. A later inventory detected an API-local `.env`; only variable names were inspected. It was preserved and was not used for migration or DB tests; its target safety was not established. No database connection, migration application, seed, container/service startup or DB-backed test was performed. **DB execution is BLOCKED** until a dedicated local MySQL instance is available and verified. Offline checks do not prove migration execution.

## Target and prerequisites

- The discovered XAMPP binary reports **MariaDB 10.4.32**, not the selected MySQL 8.4 verification target (`mysqld.exe --version`, no DB connection). It was not adopted as an alternative stack/test server.
- Use the existing pinned Node 22.13.1, pnpm 10.34.5 and Prisma CLI/client/adapter 7.10.1. Do not install a second database workflow or upgrade Prisma for this task.
- `compose.mysql.dev.yaml` pins **MySQL 8.4.7 LTS**, supporting enforced CHECK constraints (requires MySQL 8.0.16+). It is development/test infrastructure only. It binds `127.0.0.1:3307`, uses database `vocastep_local_test`, non-root user `vocastep_test`, and project `vocastep-db-dev`.
- Use this database exclusively for disposable automated verification; no developer/student accounts or valuable data. The name alone is not proof: verify its origin, emptiness, ownership and connection settings first. Do not use an existing application `DATABASE_URL`, production/staging, a tunnel/proxy, or a remote host.
- The opt-in commands use only explicitly supplied `DATABASE_URL_TEST` and require `VOCASTEP_DB_TEST_DISPOSABLE=vocastep_local_test`. The guard rejects production mode, non-loopback hosts, a different DB name, root/missing credentials, query options and fragments. This guard supplements the operator's target verification; it cannot detect an SSH tunnel on loopback.
- No package or server installation is needed. Install existing locked dependencies with `pnpm install --frozen-lockfile` and run `pnpm prisma:generate` before the opt-in commands if not already generated by normal validation/build.

## Start the dedicated Compose service

Start Docker Desktop yourself when ready; this task did not start machine services. Put its Docker CLI on PATH. Check `docker version` and `docker compose version`; both client and Engine must work. Before the first start, inspect these names and port:

```sh
docker compose ls
docker volume ls --filter name=vocastep-db-dev_mysql-test-data
docker ps -a --filter label=com.docker.compose.project=vocastep-db-dev
```

If any matching volume/container exists with uncertain ownership or valuable data, stop and investigate; do not reuse or delete it. Check that localhost port 3307 is unused. A first start should create a fresh dedicated volume `vocastep-db-dev_mysql-test-data`; future starts retain only this test database. Do not change the project name and silently adopt an existing volume.

The repository provides `.env.mysql.example` with empty credential fields. Outside this task, copy that template to ignored `.env.mysql.local` and supply separate, unique local-only passwords (or provide the same variables securely to the process). No real env file is generated by scripts. Do not echo credentials or run `docker compose config` without `--quiet`, since rendered configuration contains them. This development container receives credentials through its environment; it is not a production provisioning method.

```sh
pnpm db:start
```

This runs only `mysql-test` with a 120-second readiness limit. Its localhost ping checks server availability; the migration tool additionally authenticates with bounded attempts and executes `SELECT 1`. If startup fails, inspect Docker locally without sharing credential-bearing output; do not delete the volume. Image pulls need registry access.

## Supply the test connection privately

Use a private process-environment/IDE mechanism for `DATABASE_URL_TEST`: MySQL protocol, dedicated non-root user/password, loopback, port 3307, database `vocastep_local_test`, no URL options. Percent-encode credentials when constructing the URL. Do not type literal credentials into shared terminal history, paste full URLs into reports, or commit a real `.env`. Set `VOCASTEP_DB_TEST_DISPOSABLE` to `vocastep_local_test` only after confirming the target is reserved and disposable. DB tools intentionally do not load these variables from dotenv or fall back to `DATABASE_URL`.

From the repository root:

```sh
pnpm prisma:validate
pnpm prisma:generate
pnpm prisma:check-migration
pnpm db:migrate
pnpm db:status
pnpm db:test
pnpm db:migrate
pnpm db:status
```

`db:migrate` authenticates/readies the server, verifies the target has no unexpected tables and no rows in application tables, then uses **`prisma migrate deploy`**, never reset/db push. First application requires an empty schema; repeat application permits the known foundation plus Prisma history only, with no application rows. Prisma output is captured and not forwarded because it can contain datasource details. Command failures are nonzero; driver text and SQL are suppressed. If verification fails, confirm target/readiness/credentials and review migration/schema privately; do not bypass checks or clear existing records.

`db:status` uses the same target guard/readiness checks and `prisma migrate status`. It reports success only on exit 0, without printing the URL. As of Prompt 32A, `prisma:status` delegates to this guarded disposable-target workflow too; it no longer loads the API `.env` or forwards raw Prisma output. Use `db:status:learning-test` for the separately confirmed isolated MariaDB target, or the existing explicit XAMPP status command for its approved local target.

Prisma configuration now rejects database-backed CLI commands outside guarded
local runners. After their existing live target/precondition checks, runners pass
an internal process-only `VOCASTEP_PRISMA_PREFLIGHT` marker containing only the
exact host/port/schema. Do not set it manually or treat it as a secret/permission
boundary: database credentials and IAM remain authoritative. Missing/mismatched
preflight, remote/unknown targets, production mode, `migrate dev/reset/resolve`
and `db push/execute` are refused. Offline validate/generate/format and the
schema-only migration consistency diff remain usable without a real datasource.
There is currently no approved production migration runner; a controlled release
needs its own reviewed backup/restore/rollout procedure before this policy is
extended. This task did not apply any migration.

`db:test` is separate from normal `pnpm test`/`pnpm validate` and CI. Explicit invocation with missing configuration fails, rather than passing/skipping. Before the native runner inserts fixtures, it verifies all nine application tables and complete reviewed migration checksums. Compose requires zero application rows; authorized XAMPP permits existing content while auth tables must be empty. Run only one DB verification process at a time on this exclusively reserved target. It runs the real lazy `PrismaService` against MySQL and verifies:

- `SELECT 1`, completed migration history, all four tables, three enums, named indexes, three RESTRICT/CASCADE foreign keys and the enforced normalized-email CHECK via `information_schema`.
- User create/read, default STUDENT/ACTIVE, related profile/CEFR, UTC timestamp round-trip through Prisma and raw SQL, uniqueness, invalid-email rejection and restricted user deletion.
- Cleanup in `finally`, in a short transaction deleting only profiles/users with the exact randomly generated IDs from this run. No truncate, broad deletion, or cascade changes. Unexpectedly successful negative-test inserts are also tracked for cleanup. Cleanup/disconnect failures fail the command; never delete unrelated rows to recover.

Only synthetic `example.test` addresses and disabled password-hash fixtures are inserted, then removed. No seeded admin or reusable account exists. Driver exceptions and assertion failures in DB tests are converted to fixed messages plus bounded Prisma codes, keeping URLs/SQL/records out of output. Unit/HTTP tests separately exercise the guard and error redaction without MySQL. The migration SQL was left intact; schema diff/SQL inspection remain offline checks, not evidence that MySQL accepted it.

After all checks, stop only the service started for this workflow:

```sh
pnpm db:stop
```

This preserves the dedicated volume. Never use volume deletion, `down -v`, migration reset, DROP DATABASE or TRUNCATE. A failed process may leave its own synthetic records; investigate that run's exact IDs privately rather than wiping tables. Leave unrelated Docker services and databases alone.

## If Docker cannot run

Do not install Docker/MySQL or start unrelated machine services automatically. Ask the developer to provide an empty disposable local **MySQL 8.4** database named `vocastep_local_test`, a dedicated non-root user scoped to that database with DDL/DML privileges sufficient for Prisma Migrate, and a loopback listener. The owner must verify it is new/empty and contains no valuable data before supplying the URL through a private environment mechanism. Run the same guarded generate/migrate/status/test procedure; no Compose dependency is required for these commands.

If no such target exists, report migration deploy/status/metadata/DB tests as **BLOCKED/NOT RUN**. Run offline `pnpm validate` and confirm `/api/v1/health` without `DATABASE_URL`; health is process liveness only. Resolve this execution gate before Prompt 05 — Authentication and Identity API. CI remains offline; no database service or repository secret was added.

## Verification record

| Command/check actually performed | Result |
| --- | --- |
| `node --version`, `pnpm --version`, installed package metadata | PASS: Node 22.13.1, pnpm 10.34.5, Prisma CLI/client/adapter 7.10.1 |
| `pnpm install --frozen-lockfile` | PASS; lockfile up to date; existing optional build-script warnings remain |
| `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration` | PASS offline; no DB connection/application |
| `pnpm validate` | PASS: format, lint, strict typecheck, 27 unit tests, 41 HTTP/safety tests, web/API production builds |
| `pnpm --filter @vocastep/api lint`, `pnpm --filter @vocastep/api exec tsc --noEmit` after final DB preflight refinement | PASS |
| `pnpm db:migrate`, `pnpm db:test` with the opt-in variables absent | Expected nonzero exit 1 with fixed missing-configuration guidance; no connection/test insertion attempted |
| Docker `compose --env-file .env.mysql.example -f compose.mysql.dev.yaml config --quiet` with randomly generated process-only values | PASS; no real env file, rendered credentials, Engine access or service startup |
| Production `node apps/api/dist/main.js` from root, DB variables removed, temporary port 3101 | PASS: health HTTP 200, Swagger 404; child process stopped. Running from root avoids loading the preserved API-local `.env`. |
| `git diff --check`, `git status --short --untracked-files=all`, ignore checks | PASS; files remain untracked on master, no stage/commit/push; real env ignored and source template visible. With no tracked baseline, diff-check alone cannot verify untracked source contents. |
| Live migration deploy/status, SELECT 1/catalog queries and DB-backed assertions | BLOCKED/NOT RUN: no confirmed running local MySQL target |

An initial focused lint run caught an unsafe throw in `finally`; it was corrected and subsequent lint/typecheck/validation passed. A first Compose validation helper used a .NET method unavailable in Windows PowerShell; the helper was rerun using Python process-only random values and Compose validation passed. Neither failed helper connected to MySQL or changed machine services.


## Prompt 09 current target gate

The schema/history allowlist now also knows `20261019000000_learning_engine` and its four learning tables. SHA256 verification still checks every applied historical SQL artifact; populated auth/learning tables remain refused. The native runner includes four learning scenarios with exact fixture-ID cleanup; it does not clear user-owned records.

Prompt 18 adds `20261019010000_media_storage`, four nullable MediaAsset fields and owner-scoped MediaUploadIntent. The same guarded workflow now expects six checksum-matching migrations and 14 empty application tables after fixture cleanup; it still refuses existing auth/learning/upload records. The native runner includes a real Prisma media lifecycle/concurrency/review test with fake object storage. In this run the separate `vocastep_learning_engine_test_b49f73c12a80` was created, migrated, checked and tested (30/30) on loopback:3306 MariaDB 10.4.32. No fixture remains; the empty schema and migration history are retained. `vocastep_dev` was read only and still has five migrations. Its new migration requires a separately authorized data-preserving rollout; do not weaken the guard or reset it.

Actual current read-only inspection: MariaDB10.4.32, confirmed vocastep_dev, four complete historical migrations, two users and two topics. The guarded deploy was refused because application records already exist. The status command exited nonzero; read-only history confirms only the four older migrations. Tests refuse incomplete known schema. Consequently the new learning SQL and DB suite are NOT RUN/APPLIED. No user, content, migration-history row, environment value or server setting was changed. Do not delete the users or bypass the guard. Resolve ownership and safe database preparation privately before repeating generate/deploy/status/test; prior successful DB reports remain historical evidence.

## Local API/media startup (Prompt 23)

API health does not require a DB connection or migration. Validate privately supplied API configuration with `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts`, then use `pnpm dev:api` from root (or `pnpm --filter @vocastep/api start:prod` after a successful build). Check the port first; do not stop an existing user server. Read `/api/v1/health` and development `/api/docs`; Swagger defaults off in production. Health is process liveness, not a DB/storage readiness result.

Only `NODE_ENV=development` permits a configured HTTP loopback media gateway ending `/api/v1/media-assets`; remote S3 endpoints stay HTTPS. The gateway uses asset IDs, not bucket object keys. For local HTTP media use `pnpm dev:web`; a Next production build retains HTTPS-only media. See [MEDIA_STORAGE.md](./MEDIA_STORAGE.md#environment-specific-url-contract-prompt-23) for variable responsibilities, env-loading precedence and the guarded `pnpm media:smoke:r2` workflow. Storage smoke can create/delete one owned fixture; it does not migrate/query the database or verify browser CORS. None of these startup instructions authorizes running the separate DB-writing workflows above.

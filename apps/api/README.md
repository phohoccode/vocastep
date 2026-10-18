# VocaStep API

NestJS with strict TypeScript. Run commands from the workspace root; see [root README](../../README.md) for setup, environment, checks and scope.

`pnpm dev:api` generates the Prisma client and serves process liveness at http://localhost:3001/api/v1/health. Liveness does not query MySQL. The shared contract adds one success envelope, safe errors and `X-Request-ID`. Swagger UI is at `/api/docs` and JSON at `/api/docs-json`, enabled by default only for development/test.

Prisma 7.10.1 uses the MySQL provider and a lazy service. The initial account/security migration is generated offline; no database was configured or migrated by Prompt 03. Root `pnpm prisma:validate`, `pnpm prisma:generate` and `pnpm prisma:check-migration` need no DB. `pnpm prisma:status` requires an explicitly verified local `DATABASE_URL`.

Jest unit and HTTP integration tests run via root `pnpm test`. Authentication endpoints register/login/refresh/logout/me are implemented in Prompt 05; content, learning and classroom endpoints remain planned. See [auth contract](../../docs/AUTH_API.md), [database scope](../../docs/DATABASE.md) and [session lifecycle ADR](../../docs/decisions/0001-learning-session-lifecycle.md).

Prompt 04 adds opt-in `pnpm db:migrate`, `pnpm db:status` and `pnpm db:test` (root), requiring an explicitly confirmed disposable loopback `DATABASE_URL_TEST`, never the API URL. Generate the client first. See [local database workflow](../../docs/LOCAL_DATABASE.md) for Compose/manual setup, safety guards and cleanup. The new DB suite is outside default unit/HTTP test discovery and CI; missing explicit configuration fails. Docker Engine is unavailable on the inspected machine, so live migration/test execution remains blocked. No auth endpoints were added.

Prompt 05 supersedes that blocker for the explicitly authorized local XAMPP target: `vocastep_dev` on MariaDB 10.4.32 was proved empty, migrated and tested with real Prisma/HTTP auth. Use root `db:migrate:xampp` / `db:status:xampp` / `db:test:xampp` with explicit `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev`. DB tests use Node's native runner; offline tests stay on Jest. Oracle MySQL 8.4 execution remains NOT RUN. Existing `.env` was preserved. Auth defaults disabled until private JWT secret/configuration is supplied; health never queries DB.

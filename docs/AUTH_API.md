# Authentication and identity API (Prompt 05)

Admin content routes reuse this access JWT/session contract and then check the current database role with `AdminGuard`; the role is never accepted from a JWT/body claim. See [ADMIN_CONTENT_API.md](./ADMIN_CONTENT_API.md) for ADMIN authorization, trusted-Origin writes and test-only ephemeral principals.

## Implemented contract

All routes use `/api/v1/auth`, the existing single success envelope, safe error envelope and `X-Request-ID`. Auth replies use `Cache-Control: no-store`. Passwords/hashes, opaque refresh tokens, rotation-family identifiers, SQL and driver errors are never public response fields. The one intentional credential in JSON is the short-lived `accessToken` from login/refresh. Swagger UI `/api/docs` and `/api/docs-json` describe the DTOs, security schemes, cookie and response/error contracts; production still defaults Swagger off.

Unexpected persistence failures use the existing safe 500 contract; disabled auth or missing DB configuration uses 503. Neither exposes raw driver text. Guard-level rejections occur before controller response headers, while successful auth responses and controller-handled failures set no-store.

| Method/path | Input | Success | Expected errors |
| --- | --- | --- | --- |
| POST `/auth/register` | email, password, displayName only | 201, public user/profile; does not sign in | 400 validation, 409 normalized email conflict, 403 Origin, 429 rate, 503 disabled/unavailable |
| POST `/auth/login` | email, password only | 200, `{user, accessToken, tokenType: "Bearer", expiresIn}` plus refresh cookie | 400 validation, generic 401 for unknown/wrong/inactive, 403/429/503 |
| POST `/auth/refresh` | empty or `{}` body, refresh cookie | 200, same access data and a replacement cookie | 400 extra input, 401 missing/malformed/expired/revoked/reused cookie, 403/429/503 |
| POST `/auth/logout` | empty or `{}` body, optional refresh cookie | 204 with no body, clears cookie and revokes the family | idempotent for missing/malformed/unknown/revoked cookie; 400/403/429/503 still possible |
| GET `/auth/me` | `Authorization: Bearer …` | 200, public user/profile | 401 missing/invalid/expired token, deleted/inactive user; 503 disabled/unavailable |

Public user fields: `id`, normalized `email`, trimmed `displayName`, current database `role`, and minimal `learnerProfile.selectedCefrLevel` (nullable). Registration always writes `STUDENT`/`ACTIVE` with a learner profile in a Prisma transaction/nested create. The global whitelist rejects privilege/hash/session/audit fields. No teacher/admin signup or sample accounts exist. Email is trimmed/lowercased in both DTO and service before queries/writes; the existing unique index and normalized-email CHECK remain intact.

Password policy: 12–128 characters at registration; no forced composition and no trimming/truncation. Login accepts 1–128 characters so incorrect credentials receive the generic authentication response. `@node-rs/argon2` 2.2.2 supplies Windows/Linux prebuilt native binaries; verified on the pinned Windows Node runtime. Argon2id uses 19 MiB memory, two passes, parallelism 1 and 32-byte output with a fresh random salt. Unknown users also perform expensive verification against a lazily generated dummy hash. Native hashing errors do not produce raw public errors.

## Tokens and rotation

`@nestjs/jwt` 11.0.2 signs access JWTs with HS256 only, validated issuer/audience, subject, random jti, expiry and `tokenUse=access`. Default/max lifetime is 900 seconds. The reusable `AccessTokenGuard` validates signature/claims and loads the active user on each request; `CurrentUser` supplies a typed public identity. Client-provided role/user IDs never establish authorization. Future modules must add ownership/membership checks beyond this identity guard.

Refresh tokens are cryptographically random 32-byte base64url values. Only SHA-256 hashes go into `RefreshTokenSession`. A new `familyId` plus family/revocation index is introduced by forward migration `20261018010000_refresh_rotation_family`; existing records are backfilled to independent families using their existing IDs. The original migration is unchanged.

Refresh runs in a short transaction. It atomically consumes an unrevoked, unexpired session with a conditional update before creating the replacement in the same family. Expired/inactive/reused tokens cause family revocation that commits before a 401 is raised. Concurrent reuse cannot create two surviving sessions: the loser revokes descendants of the winning request. Clients must serialize refreshes; a successful racing response may carry a cookie that has already been revoked by replay detection. No refresh family/IP/user-agent tracking beyond the minimum rotation identifier is stored.

Logout revokes the current family, including when presented with an already-consumed ancestor, and clears the cookie before DB work. Existing access JWTs remain valid until their short expiry while the account is active; logout is refresh-session revocation, not an access-token denylist. Refresh expiry is sliding from each successful rotation; absolute session lifetime/account-wide revocation is deferred. No audit events containing sensitive input are added.

## Cookies, Origin, CORS and rate limits

- Cookie: `vocastep_refresh`, HttpOnly, SameSite=Lax, Path=`/api/v1/auth`, no Domain, max age from validated refresh lifetime. Production always uses Secure; HTTP localhost development/test omits Secure. Clearing uses exactly the same scope/flags. Duplicate/oversized cookie headers are rejected as absent; malformed/failed refresh clears the stale cookie.
- Every auth POST requires `Origin` exactly equal to validated `WEB_ORIGIN`, even for curl/native clients; missing/`null`/different origins fail 403. `Sec-Fetch-Site: cross-site` is rejected. This protects login, refresh and logout from cookie-based CSRF in the chosen same-site deployment. Cross-site cookies/SameSite=None are not offered in this version; review topology before deployment.
- CORS uses the one explicit origin plus credentials and exposes request ID; never wildcard. A disallowed browser origin cannot read credentialed replies, and POST Origin checks also prevent state changes. Clients use credentials for refresh cookies and keep access tokens in memory, never localStorage/sessionStorage.
- `@nestjs/throttler` 6.7.1 limits each sensitive POST per socket IP/per route (default 10 in 60 seconds). `/me` uses access validation without the auth POST throttle. Do not enable proxy trust blindly; this version uses the actual socket peer, not untrusted forwarded IPs. Storage is in-memory/per-process; production with multiple replicas must configure shared rate storage or a trusted gateway before rollout. No Redis/provisioning is added here.

## Configuration and local startup

Auth defaults disabled (`AUTH_ENABLED=false`/absent). Disabled auth routes return 503; health remains live, and Prisma is still lazy. When enabled, `JWT_ACCESS_SECRET` must be supplied privately and contain at least 32 bytes of independently generated material; no built-in secret exists. Validating config never connects to the DB. Auth-enabled health can also start with no DB URL; persistence failures happen only when a dependent endpoint is called.

The API example lists exact names. Non-secret defaults are issuer `vocastep-api`, audience `vocastep-web`, access TTL 900 (range 60–900), refresh TTL 604800 (range 300–2592000), rate limit 10 (1–1000), rate window 60 seconds (1–3600). Issuer/audience are bounded identifiers. Production requires explicit HTTPS `WEB_ORIGIN`. The JWT secret is used only server-side, never `NEXT_PUBLIC_`.

Generate a secret locally using Node's `crypto.randomBytes(48).toString('base64url')`, then inject it through a private process/IDE secret mechanism as `JWT_ACCESS_SECRET` with `AUTH_ENABLED=true`; do not print it into shared terminal history or store it in this document. This task did not generate/write a reusable local secret or edit/create the real API `.env`. Runtime tests use ephemeral in-memory secrets passed only to their child process.

For XAMPP development, follow [LOCAL_DATABASE.md](./LOCAL_DATABASE.md). The existing API `.env` already selected `vocastep_dev`, so it was preserved byte-for-byte. No global DB users or system schemas were touched. Application startup can use its existing local DB settings; opt-in DB commands require a separate explicit confirmation. MariaDB is authorized for local development only; production target remains an independent decision/verification.

## Verification boundaries

Offline Jest unit/HTTP tests use a typed in-memory repository double, real Argon2/JWT, the real controllers/guards/validation/envelopes/Swagger and no DB. They cover invalid input/mass assignment, safe conflict/errors, signature/expiry/issuer/audience/use checks, deleted/inactive users, cookie flags, Origin/CORS, rate limits, rotation/replay/logout and secret redaction. Normal `pnpm test`/`pnpm validate` stay offline.

Opt-in Node test runner DB suites exercise the real Prisma adapter/repository and Nest HTTP stack against the guarded local target. Node's runner is used because the native adapter/Prisma calls failed within Jest's VM despite successful equivalent Node calls; no ORM/constraint downgrade was made. Tests verify schema metadata, UTC, actual CHECK/unique/FK enforcement, full auth persistence, transactional rotation and a real concurrent refresh race. Each test uses a unique `example.test` email/ID and exact-record cleanup in `finally`, deleting only its own sessions/profile/user. Driver/assertion output is redacted and failures remain nonzero; no skip is used to hide missing configuration.

MariaDB 10.4.32 execution is verified separately from Oracle MySQL 8.4. **MySQL 8.4 migration/auth execution is NOT RUN** until its dedicated engine is available. MariaDB 10.4 is an old development installation; this task neither upgraded it nor established production readiness.

## Executed validation record

| Command/check | Actual result |
| --- | --- |
| `node --version`, `pnpm --version`, installed Prisma package metadata | PASS: Node 22.13.1, pnpm 10.34.5, Prisma CLI/client/adapter 7.10.1 retained |
| `pnpm --filter @vocastep/api add @nestjs/jwt@11.0.2 @nestjs/throttler@6.7.1 @node-rs/argon2@2.2.2 --save-exact` | PASS; only these direct auth dependencies added; one root lockfile |
| `pnpm install --frozen-lockfile` | PASS; existing optional install-script warnings remain |
| `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration` | PASS; initial artifact retained plus reviewed forward-family migration |
| `pnpm db:migrate:xampp` and `pnpm db:status:xampp` with explicit local confirmation | PASS on MariaDB 10.4.32 / vocastep_dev; both migrations actually deployed; repeat deploy/status also passed |
| `pnpm test` | PASS; final full validation ran 39 unit and 71 HTTP/safety cases, including XAMPP guard tests |
| `pnpm db:test:xampp` with explicit local confirmation | PASS: 7 real DB tests, zero skipped; includes actual auth persistence and concurrent rotation race |
| `pnpm validate` | PASS: schema/migration, formatter, ESLint, strict typecheck, offline tests and production builds for both apps |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/runtime-smoke.ts` with explicit local confirmation | PASS: built API health with auth disabled/no secret and enabled/no DB; safe dependent 503; DB register/login/me/refresh/logout; revoked-refresh 401; request ID; development OpenAPI and production docs 404; exact fixture cleanup and child shutdown |
| `git diff --check` and `git status --short --untracked-files=all` | PASS; repo remains untracked on master, no stage/commit/push. A clean diff is not itself proof about untracked contents; formatter/lint/typecheck/tests cover the changed source. |
| Oracle MySQL 8.4 migration/auth DB tests | NOT RUN: Docker Engine unavailable; MariaDB results do not establish MySQL execution compatibility |

Intermediate checks exposed Windows catalog table-case differences and the Jest VM/Prisma driver issue; metadata comparisons were made case-aware and only DB tests moved to Node. Initial type/lint/DTO tests also caught an inherited registration password-length validator problem, which was corrected with explicit subclass validation. All listed final checks passed after those fixes. No schema constraint was weakened to make a test pass.

Changes are confined to the API auth module/configuration, its tests/DB verification tooling, Prisma family schema/forward migration/checker, API dependencies/root scripts/lockfile, safe env example and related README/docs. The web app/design, real env file, original migration, CI database settings and unrelated user work were not edited. No credentials were generated into files, no default accounts were seeded, and no Git staging/commit/push occurred. Next: **Prompt 06 — Content and CEFR API foundation**, scoped by the next user prompt, with Oracle MySQL verification retained as a separate release gate.

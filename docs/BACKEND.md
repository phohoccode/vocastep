# Backend Standards

Prompt 03A adds ADMIN owner-scoped text import: bounded CSV/JSON preview,
persisted batches/rows/action receipts, synchronous row transactions, explicit
no-overwrite decisions and resumable idempotent retries. See
[BULK_IMPORT_API.md](./BULK_IMPORT_API.md); provider/media jobs remain deferred.

The implemented AdminModule reuses AuthModule guards/identity and the shared response/validation/error pipeline. Thin controllers delegate to AdminService, AdminRepository/transaction unit and an independently unit-tested PublicationService. All writes plus AuditLog events use short Serializable transactions with bounded conflict retries. See [ADMIN_CONTENT_API.md](./ADMIN_CONTENT_API.md) for the full Prompt 07 contract.

## 1. Core choices

Use NestJS with TypeScript, REST endpoints, Prisma ORM and MySQL.

## 2. Suggested structure

```text
apps/api/src/
├─ main.ts
├─ app.module.ts
├─ common/
│  ├─ decorators/
│  ├─ filters/
│  ├─ guards/
│  ├─ interceptors/
│  ├─ dto/
│  └─ utils/
├─ config/
├─ auth/
├─ users/
├─ cefr/
├─ topics/
├─ vocabulary/
├─ learning/
├─ classrooms/
├─ assignments/
├─ attendance/
├─ reports/
├─ media/
└─ admin/
```

Use a conventional module/controller/service separation:

- Controller: route definitions and HTTP-specific concerns.
- DTO: request validation and transformation.
- Service: business rules and orchestration.
- Prisma service/repository layer: database operations.

Avoid oversized service classes; split by cohesive use case when needed.

## 3. API defaults

- Global prefix: `/api/v1`.
- JSON request/response bodies.
- DTO validation globally with whitelist and rejection of unexpected fields.
- Use a consistent exception filter/response shape (see `API_CONVENTIONS.md`).
- Apply pagination, maximum page sizes and filters to list endpoints.
- Keep secrets and URLs in environment configuration.
- Generate and expose API documentation with Swagger/OpenAPI for development and authorized use.

## 4. Business rules must run server-side

- Verify that the authenticated user belongs to a class before exposing class results.
- Verify teacher ownership/permissions before allowing assignment, attendance or report changes.
- Generate question sets and evaluate answers on the server.
- Calculate scores on the server. The browser may display a preview, but cannot submit a trusted score.
- Check the required sequence of the five activity types.
- Prevent multiple submissions from creating duplicate results; use session state/idempotency where appropriate.
- Do not accept `userId`, role, ownership or student identity blindly from a request body.

## 5. Transactions and performance

- Use Prisma transactions only for short groups of dependent database writes.
- Do not perform audio playback, external file uploads, network waits or other lengthy operations inside an open transaction.
- Add indexes for foreign keys and common list/report filters after reviewing query patterns.
- Use select/include carefully; do not return password hashes, refresh-token hashes or unnecessary records.
- Set sensible request-body and upload-size limits.
- Managed media uses a lazy S3-compatible provider with server-only configuration. The MediaModule records expiring owner-scoped upload intents and finalizes verified objects as DRAFT through Prisma; provider network requests remain outside database transactions. Approved delivery returns bytes through the API, while private Admin previews use short signed GETs. See [MEDIA_STORAGE.md](./MEDIA_STORAGE.md).

## 6. Background work

For the MVP, create in-request notifications where reasonable. If scheduled reminders or bulk report exports grow, introduce a queue such as BullMQ with Redis as a separate planned decision. Do not add infrastructure without a real requirement.

## 7. Implemented API/persistence foundation

- Global success interception and safe exception filtering are registered through `APP_INTERCEPTOR`/`APP_FILTER` in `AppModule`; controllers return raw domain data. Use `@ResponseMessage` for a stable endpoint message and explicit `ResponsePayload` only when pagination metadata is needed.
- Request middleware accepts `X-Request-ID` only with 1–64 ASCII letters/digits/dot/underscore/hyphen, starting with a letter/digit, without whitespace; otherwise it generates a UUID. It runs before CORS/body parsing. The response header is exposed to the configured web origin and the same ID is used by error bodies/logs. The ID is diagnostic, not an identity or authorization proof.
- Validation keeps transform/whitelist/forbid settings, hides target/value, and creates safe field-level details. The exception filter discards arbitrary exception messages, including `HttpException` messages, in favor of stable status messages/codes. Non-validation `error.details` is `[]`.
- Unexpected-error diagnostics log request ID/status, bounded error class, a stack fingerprint and up to five basename/line/column locations. Raw error messages, full stack/paths, SQL, request bodies/cookies and student data are not logged by the filter. This still allows failures to be correlated and grouped without leaking secrets.
- Swagger UI `/api/docs` and raw OpenAPI JSON `/api/docs-json` are enabled by validated `SWAGGER_ENABLED`, defaulting on for development/test and off for production. These documentation routes intentionally serve HTML/spec JSON rather than API envelopes. Health and the five Prompt 05 auth routes are documented; see [AUTH_API.md](./AUTH_API.md).
- `PrismaModule` exports a wrapper `PrismaService`; access its lazy `client` only from services/repositories. Missing `DATABASE_URL` yields service-unavailable if client access is requested. Importing the module, starting the API and checking health never call `$connect` or a query. Instantiated clients disconnect on module teardown.
- `/api/v1/health` remains process liveness and does not claim database readiness. A DB readiness endpoint is deferred until there is an actual database-dependent use case.


## 8. Content foundation (Prompt 06)

A cohesive ContentModule contains the static CEFR catalog and the public topic/sense reads, with DTO validation, thin controllers, service-level public/media projections and Prisma repository queries. It reuses all existing interceptors/filters/request IDs and lazy DB lifecycle. No authoring write endpoints, frontend, learning sessions or classroom APIs are added. See API_CONVENTIONS.md for contracts and DATABASE.md for the normalized schema. Split modules only as later authoring/learning responsibilities warrant it.

## Learner read model (Prompt 25A)

`LearnerModule` adds dashboard/history/progress/review reads over the existing
LearningSession/attempt/question/answer relations. LearningModule remains the
sole owner of learning lifecycle/scoring writes; this is a read projection, not
a second progress store or mastery engine. Thin controllers reuse existing auth
and LearnerGuard. LearnerRepository performs parameterized scalar aggregation
in short RepeatableRead transactions so counts/pages share a snapshot; there are
no writes, external calls or per-item database queries. Current topic publication
and sense/entry visibility are enforced before serialization. See
[LEARNER_PROGRESS_API.md](./LEARNER_PROGRESS_API.md) for the final contract.

## Teacher/classroom foundation (Prompt 26A)

ClassroomModule adds owner-scoped TEACHER management under `/classrooms` and
STUDENT membership reads/join under `/student/classrooms`. ADMIN has no implicit
ownership bypass. It reuses active DB identity, trusted-Origin write protection,
strict DTOs, envelopes/request IDs/Swagger, Prisma and transactional AuditLog.
Join codes use random 128-bit values, SHA-256-only persistence, seven-day expiry
and the existing throttler (10/IP/minute, memory per process). Serializable writes
retry bounded contention; RepeatableRead lists keep count/page consistent.
Archive/removal preserve history. See [CLASSROOM_API.md](./CLASSROOM_API.md).
Assignments, attendance, reports, notifications and frontend remain deferred.

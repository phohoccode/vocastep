# API Conventions

Prompt 03A implements six ADMIN owner-scoped text import routes under
`/admin/content-imports`; see [BULK_IMPORT_API.md](./BULK_IMPORT_API.md). They reuse
the existing envelope and safe errors, adding rich row diagnostics inside data.

Prompt 07 adds 23 ADMIN-only content, membership, vocabulary and media-review operations. See [ADMIN_CONTENT_API.md](./ADMIN_CONTENT_API.md) for exact paths, DTOs, lifecycle, authorization, quality errors and examples. Public catalogue routes remain public; admin routes always require enabled auth, a bearer access JWT and the current database ADMIN role, with trusted Origin on writes.

## 1. Base URL and response envelope

Base path: `/api/v1`.

Successful response shape:

```json
{
  "success": true,
  "message": "Topics retrieved successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

`meta` is optional for non-paginated responses. Use one envelope consistently; do not make frontend helpers guess whether the actual payload is in `data`, `result`, or `items`.

The API applies this success envelope once in a global interceptor. Controllers return domain data; they must not pre-wrap a `{ success, message, data }` object. Endpoints with HTTP 204 return no body and are not wrapped. When `meta` is needed, a controller returns an explicit response payload containing metadata.

Error response shape:

```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  },
  "requestId": "request-correlation-id"
}
```

Never include stack traces, secrets or internal database error text in production error responses.

`error.details` is always present as an array. Validation details contain only safe field names, stable constraint codes and generic messages; submitted values are not echoed. Other errors use an empty array. Every request receives a bounded `X-Request-ID` response header; safe inbound IDs are reused, invalid/unbounded IDs are replaced with a UUID, and errors repeat the same ID in the response body.

Validation details use `{ field, codes: string[], messages: string[] }`, flattened for nested properties, with a 50-detail limit and safe field names. A custom validator message may contain user input, so only allowlisted generic messages are returned; unknown constraint codes become `invalid`. HTTP 400/401/403/404/409/422/429 map to `BAD_REQUEST`/`UNAUTHORIZED`/`FORBIDDEN`/`NOT_FOUND`/`CONFLICT`/`UNPROCESSABLE_ENTITY`/`TOO_MANY_REQUESTS`. Unexpected failures use `INTERNAL_SERVER_ERROR` and a generic message. HTTP exception messages are deliberately not reflected; add reviewed public error mappings when future business cases need more detail.

## 2. HTTP status conventions

- `200 OK`: successful read/update/action with a response body.
- `201 Created`: resource created.
- `204 No Content`: successful operation with no response body, if this convention is used consistently.
- `400 Bad Request`: malformed request or invalid parameters.
- `401 Unauthorized`: unauthenticated/invalid authentication.
- `403 Forbidden`: authenticated but not authorized.
- `404 Not Found`: resource does not exist or is intentionally hidden from unauthorized callers.
- `409 Conflict`: duplicate/current-state conflict, e.g. assignment already submitted.
- `422 Unprocessable Entity`: optional convention for well-formed requests failing business validation. Use consistently with `400`.
- `429 Too Many Requests`: rate limit.
- `500 Internal Server Error`: unexpected server failure.

Swagger/OpenAPI is available at `/api/docs` with JSON at `/api/docs-json` only when `SWAGGER_ENABLED=true`. It defaults on in development/test and off in production. Health, shared envelopes, authentication and the Prompt 06 public content catalogue are implemented; learning and classroom endpoints remain planned.

## 3a. Public content catalogue (Prompt 06)

All routes below use the global `/api/v1` prefix, standard success/error envelope and `X-Request-ID`; they are public and do not require authentication. Swagger documents each response envelope and public access.

- `GET /cefr-levels` returns the static ordered catalog `PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2` with `code`, display `label`, `sortOrder` and learner-friendly `description`. It does not query Prisma.
- `GET /topics?level=B1&search=travel&page=1&limit=20` returns only published, nonfuture topics. `level` is optional but never falls back to another level; `search` is a trimmed bounded literal substring (wildcards are escaped), `page` defaults to 1 and `limit` defaults to 20 with maximum 50. Pagination metadata is `page`, `limit`, `total`, `totalPages`.
- `GET /topics/:slug` returns a published topic, level metadata, safe approved cover metadata and `vocabularyCount`. Unknown, draft, archived and future topics share the public 404 response.
- `GET /topics/:slug/vocabulary-preview?page=1&limit=20` returns ordered, exact sense associations with headword, Vietnamese meaning, examples, IPA, topic/sense level metadata and approved image/audio metadata. It is a catalogue preview, not an assessment-question payload; later activity endpoints must not expose correct answers before submission.

Public media output contains only HTTPS URLs without credentials/query/fragment; image media also needs nonempty alt text. Topic `id` and vocabulary `senseId` provide client identity; media storage keys/statuses are never returned. Missing or unapproved optional media is `null`.

## 3. Naming and pagination

- Use plural nouns for collections: `/topics`, `/assignments`, `/classrooms`.
- Use query parameters for filtering, search, sorting and pagination.
- Prefer one-based page numbers for UI pagination, with a server maximum page size.
- Use ISO 8601 UTC timestamps in API responses.
- Do not place passwords, raw tokens or secret values in URLs.

Example:

`GET /api/v1/topics?level=B1&page=1&limit=20&search=travel`

## 4. Suggested endpoint groups

### Auth and account

Implemented routes: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, and `GET /auth/me`. All auth POSTs require the configured trusted Origin. Registration returns a public STUDENT identity; login/refresh return access JWT data and an opaque HttpOnly refresh cookie; logout returns 204; me uses a bearer JWT and active DB identity. See [AUTH_API.md](./AUTH_API.md) for DTOs, cookie/error contracts and replay behavior. The older suggested password-reset and `/users/me` routes below are not implemented.

- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`
- `GET /users/me`
- `PATCH /users/me/preferences`

### Levels and content

- `GET /cefr-levels`
- `GET /topics?level=B1`
- `GET /topics/:slug`
- `GET /topics/:slug/vocabulary-preview`
- Admin-only create/update/publish endpoints for topics and vocabulary remain planned.

### Learning

- `POST /learning-sessions`
- `GET /learning-sessions/:sessionId/next-activity`
- `POST /learning-sessions/:sessionId/answers`
- `POST /learning-sessions/:sessionId/complete-activity`
- `GET /learning-sessions/:sessionId/results`
- `GET /users/me/progress`
- `GET /users/me/review-words`

Exact endpoints can change, but keep session lifecycle and activity sequence explicit. `sessionId` identifies one topic run. Individual retries belong to a `LearningActivityAttempt`; question IDs resolve to that attempt and its owning run. See [ADR 0001](./decisions/0001-learning-session-lifecycle.md). These routes remain planned; only health is implemented in Prompt 03.

### Teacher/classroom

- `POST /classrooms`
- `GET /classrooms/:classroomId/members`
- `POST /classrooms/:classroomId/assignments`
- `GET /classrooms/:classroomId/reports`
- `POST /classrooms/:classroomId/sessions` (create a class/attendance session)
- `POST /class-sessions/:sessionId/attendance`
- `GET /classrooms/:classroomId/attendance`

Every endpoint above requires role and resource-level authorization appropriate to the operation.

## 5. Example: submit answers

Request:

```json
{
  "activityType": "DICTATION",
  "answers": [
    {
      "questionId": "question-id",
      "response": "apple",
      "audioReplayCount": 2,
      "attemptCount": 1,
      "responseTimeMs": 5200
    }
  ]
}
```

Do **not** accept `score`, `isCorrect`, `correctAnswer` or a caller-provided `userId` as authoritative values. Determine the learner from the authenticated session, verify question/session ownership and compute the result on the server.

## 6. API documentation

Expose Swagger/OpenAPI in development. If enabled in production, protect it or restrict sensitive details. Keep DTOs and API response types synchronized with the implementation.


## Prompt 09 learning routes

The seven protected routes and typed payloads in [LEARNING_API.md](./LEARNING_API.md) supersede the older suggested `/learning-sessions` outline for this implementation. They are under `/api/v1/learning`, use the existing envelope/request IDs, require the active database STUDENT role and trusted Origin for writes, and return safe404 for foreign resources. Resume/start/actions use200, conflict409 and unsafe published-content422; request validation remains400. Pre-submit receipts never expose correctness. Public preview contracts remain unchanged.

## Prompt 25A learner dashboard/progress reads

The implemented STUDENT-only `GET /learner/dashboard`, `/learner/sessions`,
`/learner/progress` and `/learner/review-words` supersede the older suggested
`/users/me/progress` and `/users/me/review-words` outlines. No duplicate aliases
are registered. See [LEARNER_PROGRESS_API.md](./LEARNER_PROGRESS_API.md) for exact
queries, envelopes, first-completed-attempt scoring, current publication filters,
nullable metrics and review semantics. These read-only routes reuse current DB
identity, standard 401/403/400 errors, request IDs and bounded pagination; they
return no private question mappings or media. No mastery/review-due model is added.

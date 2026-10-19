# Teacher & Classroom API foundation — Prompt 26A

Implemented in the existing NestJS API, under `/api/v1`. This is backend foundation only: no assignments, attendance, reports, notifications, teacher frontend or account-provisioning endpoints.

## Identity, authorization and ownership

All endpoints use bearer access authentication, current active database identity, the existing success/error envelope and `X-Request-ID`. Auth-disabled requests retain 503; anonymous requests with auth enabled get 401. All writes require the configured trusted `Origin` and reject cross-site Fetch Metadata. Responses set `Cache-Control: no-store`.

- `TEACHER` exclusively manages classes owned by their authenticated user ID. Every class/membership read or mutation includes that owner in its database predicate; foreign and missing classes/members return the same 404.
- `STUDENT` exclusively joins and reads their own memberships. A current active membership permits class detail, including archived class detail, but never the roster or other learners' details.
- `ADMIN` receives 403 for both groups. Existing policy grants content/account/system administration, not an implicit classroom ownership bypass. No impersonation, promotion or cross-tenant admin endpoint is added.
- Client-supplied `teacherId`, `studentId`, `role`, owner/membership status, code hash or timestamps are rejected as unknown fields. Identity always comes from `AccessTokenGuard`, not JWT privilege claims or request data.

## Exact endpoints

| Method/path (after `/api/v1`) | Role | Input and result |
| --- | --- | --- |
| `POST /classrooms` | TEACHER | Create owned ACTIVE class; 201 teacher class view. Code initially disabled. |
| `GET /classrooms` | TEACHER | Paginated owned classes; optional `status=ACTIVE\|ARCHIVED`. Includes active member count. |
| `GET /classrooms/:classroomId` | Owner TEACHER | Teacher class view. |
| `GET /classrooms/:classroomId/members` | Owner TEACHER | Paginated ACTIVE roster; membership fields and student's `id`, `displayName` only. |
| `PATCH /classrooms/:classroomId` | Owner TEACHER | Update name, description and target level only; 200 teacher class view. Empty patch is allowed. |
| `POST /classrooms/:classroomId/archive` | Owner TEACHER | Empty body; 200 archived class view. Revokes code; retains membership/history. |
| `POST /classrooms/:classroomId/unarchive` | Owner TEACHER | Empty body; 200 active class view. Code remains disabled until rotation. |
| `POST /classrooms/:classroomId/join-code/rotate` | Owner TEACHER | Empty body; 200 `{classroomId,code,expiresAt}`. ACTIVE class required. |
| `POST /classrooms/:classroomId/join-code/disable` | Owner TEACHER | Empty body; 200 teacher class view. Clears hash/expiry, disables code. |
| `POST /classrooms/:classroomId/members/:membershipId/remove` | Owner TEACHER | Empty body; 200 membership with REMOVED status and removal timestamp. |
| `POST /student/classrooms/join` | STUDENT | Body `{code}`; 200 membership with class view. |
| `GET /student/classrooms` | STUDENT | Paginated own ACTIVE memberships in ACTIVE classrooms. |
| `GET /student/classrooms/:classroomId` | STUDENT member | Own ACTIVE membership and class view; archived class remains readable. |

All successful operations other than create return 200. Empty actions accept omitted body or `{}`; extra fields fail validation. Class IDs/member IDs are bounded to 30 ASCII alphanumeric/underscore/hyphen characters. Parameterless detail reads reject unexpected query fields. Names trim whitespace, require 1–160 characters and cannot be null. Description is optional/null or trimmed string up to 1000 characters; target level is optional/null or the existing `CefrLevel` enum (`PRE_A1`, A1, A2, B1, B2, C1, C2). Patching null clears description/target; it does not change the student's own target preference or assessed proficiency.

Pagination reuses `PaginationDto`: page default 1, range 1–100000; limit default 20, range 1–50, integers only. Teacher classes order by `createdAt DESC, id DESC`; memberships/roster by `joinedAt DESC, id DESC`. Out-of-range pages return an empty array with the actual total. Count/page use one RepeatableRead snapshot. `_count.memberships` counts ACTIVE membership records, not attendance or learning completion. Removed records are retained but excluded from roster/count.

## Envelopes and response fields

Create request:

```json
{"name":"Vocabulary group","description":null,"targetCefrLevel":"B1"}
```

Create response (illustrative opaque IDs/timestamps):

```json
{
  "success": true,
  "message": "Classroom created",
  "data": {
    "id": "classroom-id",
    "teacherId": "teacher-id",
    "name": "Vocabulary group",
    "description": null,
    "targetCefrLevel": "B1",
    "status": "ACTIVE",
    "archivedAt": null,
    "createdAt": "2026-10-19T00:00:00.000Z",
    "updatedAt": "2026-10-19T00:00:00.000Z",
    "joinCodeEnabled": false,
    "joinCodeExpiresAt": null,
    "joinCodeRotatedAt": null,
    "_count": {"memberships": 0}
  }
}
```

An empty list returns, for example:

```json
{"success":true,"message":"Classrooms retrieved","data":[],"meta":{"page":1,"limit":20,"total":0,"totalPages":0}}
```

Student list/join/detail items have `{id,classroomId,studentId,status,joinedAt,removedAt,classroom}`. `classroom` has only `id,teacherId,name,description,targetCefrLevel,status,archivedAt,createdAt,updatedAt`. Teacher detail/list/create/update/action views add code enabled/expiry/rotation metadata and `_count`. Roster items contain membership fields plus `student:{id,displayName}`. Remove returns membership fields only. All dates serialize as ISO 8601 UTC. Most actions use the default message `Request completed successfully`; rotate contains the code only in `data.code`. No example contains a working join code or credential.

Safe error example:

```json
{"success":false,"message":"Resource not found","error":{"code":"NOT_FOUND","details":[]},"requestId":"classroom-request"}
```

| Status/code | Meaning |
| --- | --- |
| 400 `VALIDATION_ERROR` | Malformed/unknown DTO field, invalid code format, level or pagination. Details contain safe field/code/message only, no submitted value. |
| 401 `UNAUTHORIZED` | Missing/invalid token, inactive identity. |
| 403 `FORBIDDEN` | Wrong role or rejected trusted-Origin/Fetch Metadata check. |
| 404 `NOT_FOUND` | Foreign/missing class or membership; no entitled student membership; all well-formed invalid, expired, disabled, rotated or archived-class codes. |
| 409 `CONFLICT` | Rotate while archived; removed student attempts to rejoin a valid code; repeated transaction contention after three executions. |
| 429 `TOO_MANY_REQUESTS` | Join attempts exceed 10/IP/60 seconds. Uses existing Nest throttler memory storage; per API process, not distributed. Successful, invalid and malformed authorized join requests consume attempts. |
| 500 / 503 | Existing sanitized internal/unavailable errors; no SQL, secrets or driver messages. |

## Code and membership lifecycle

Rotate generates 16 cryptographically random bytes encoded as 32 lowercase hex characters (128-bit entropy), with a fixed seven-day expiry. Only the rotation response delivers plaintext; class creation does not generate a code. Store only a unique SHA-256 digest. Trimming and uppercase normalization are accepted; embedded whitespace/nonhex/wrong length are rejected. Codes travel in request bodies, never query parameters/URLs. The hash is not selected into any response, Swagger schema or audit record. A high-entropy random code makes unsalted SHA-256 suitable for lookup; it is not a password hash design.

Rotation replaces the current hash immediately. Disable and archive clear it, so old codes never reactivate after unarchive. Expiry is checked in the join transaction, without a scheduler. A class whose owner is inactive or no longer TEACHER cannot be joined. Knowledge of a current code grants enrollment to an active STUDENT; there is no invite/email allowlist in the existing product. All well-formed ineligible codes share 404. No code-lookup or recovery endpoint exists.

The composite unique `(classroomId,studentId)` permits one durable membership per pair. Duplicate ACTIVE joins with a valid code return the same membership unchanged. Removal preserves original `joinedAt`, sets `REMOVED`/`removedAt`, and is idempotent; a removed student cannot undo teacher removal by reusing a valid code (409). Reinstatement and student leave are deferred because no existing product rule requires them. Archive preserves all membership and Learning records; there are no hard-delete endpoints. Existing Learning records are not retroactively assigned to a class.

Writes and owner checks use short Serializable Prisma transactions; retry P2034/P2002 at most three executions, then safe conflict. Class/membership changes serialize against archive/rotation/removal. Teacher writes add the existing AuditLog within the same transaction using action/actor/class IDs only; audit failure rolls back the operation. No raw code/hash, request body, roster or student details enter audit metadata. No new request logging exists.

## Schema and integration

Forward migration `20261019020000_classroom_foundation` adds Classroom/ClassroomMembership, two lifecycle enums, three RESTRICT/CASCADE foreign keys, unique hash, composite membership uniqueness and owner/status/time indexes. It reuses User and CefrLevel, UTC DATETIME(3), Prisma-managed updatedAt, MySQL provider and utf8mb4_unicode_ci. Six historical migration files remain untouched. No user, seed or deployment/env change is needed.

Frontend integration is deferred. Use existing in-memory bearer/session handling, credentials and trusted Origin; show 403 as role denial, not a CORS diagnosis. Teacher UI should distinguish expired enabled-code metadata from a usable code and offer rotation; plaintext cannot be recovered on reload. Never persist codes in browser storage, analytics or logs. Display archived state from student detail; student list intentionally shows active classes only. Do not infer attendance, assignment status or progress from membership count.

Migration is applied only to the isolated test target recorded below. Shared development needs a separately reviewed, data-preserving migration rollout before these endpoints can use its new tables. Do not reset/migrate `vocastep_dev` as a shortcut.

## Verification record

Final commands, actual outcomes, database target and fixture cleanup are recorded in the Prompt 26A section of [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md). Offline HTTP tests use repository doubles; the separately identified native database suite uses actual HTTP/auth/Prisma/MariaDB. Neither is a real-browser or Oracle MySQL 8.4 verification claim.

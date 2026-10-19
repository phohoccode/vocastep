# Attendance API - Prompt 29A handoff

Authoritative contract for Gemini. Base `/api/v1`. Attendance is an explicitly
created classroom meeting, independent of LearningSession, activity attempts,
assignment submissions, login or time spent online. Manual teacher marking only;
no QR, GPS, tracking, notifications or calendar integration.

Lifecycle decision: [ADR 0003](./decisions/0003-manual-classroom-attendance.md).

## Identity and exact routes

All routes require existing bearer authentication and current ACTIVE database
identity. TEACHER manages only their owned classrooms/sessions; foreign and missing
resources share 404. STUDENT can read only their own recorded attendance history.
ADMIN receives 403 on both route groups, matching the existing classroom policy.
No impersonation or account-provisioning endpoint is added.

Every POST/PATCH requires `Origin` equal to configured WEB_ORIGIN and rejects
`Sec-Fetch-Site: cross-site`. Responses use the existing envelope, request ID and
`Cache-Control: no-store`. Access tokens remain in memory in the existing frontend
auth lifecycle; no new authentication mechanism is needed.

| Method | Path after `/api/v1` | Role | Success / request |
| --- | --- | --- | --- |
| POST | `/classrooms/:classroomId/attendance-sessions` | Owner TEACHER | 201 session; `{title,startsAt}`. |
| GET | `/classrooms/:classroomId/attendance-sessions` | Owner TEACHER | 200 paginated sessions with classroom labels; `page,limit,status`. |
| GET | `/attendance-sessions` | TEACHER | 200 paginated overview of owned sessions only; `page,limit,status`. |
| GET | `/attendance-sessions/:sessionId` | Owner TEACHER | 200 `{session,summary,roster}`; `page,limit` paginate roster only. |
| PATCH | `/attendance-sessions/:sessionId/records/:studentId` | Owner TEACHER | 200 record; `{status,note?}`. Student path ID must be a current eligible member. |
| PATCH | `/attendance-sessions/:sessionId/close` | Owner TEACHER | 200 session; empty body or `{}` only. |
| GET | `/student/attendance` | STUDENT | 200 paginated own recorded marks; `page,limit`. |

The prompt's illustrative `/classes` and `/students/me` names are adapted to the
existing `/classrooms` and `/student` conventions. There are no duplicate aliases.
The global list supplies the teacher overview; detail supplies basic counts, so
there is no separate reporting endpoint.

## Request DTOs and pagination

IDs are 1-30 ASCII letters/digits/underscore/hyphen. Unknown body/query fields are
rejected by the existing strict DTO pipeline. Never send teacherId, creator,
markedById, classroom ownership, studentId or role fields in a request body.

CreateAttendanceDto:

| Field | Rule |
| --- | --- |
| `title` | Required trimmed string, 1-160 characters, non-null. |
| `startsAt` | Required strictly valid ISO UTC date/time ending `Z`, four-digit year 1000-9999, seconds required, optional 1-3 fractional digits. Past/future allowed. Stored/returned at millisecond precision. Offsets and date-only strings are rejected. |

MarkAttendanceDto:

| Field | Rule |
| --- | --- |
| `status` | Required `PRESENT`, `ABSENT`, `LATE` or `EXCUSED`, case-sensitive. No UNMARKED write value. |
| `note` | Optional/null trimmed string, max 500 characters. Omitted preserves existing note; null clears it; absent on initial mark stores null. Empty trimmed string is allowed. Visible to that student and the owning teacher. |

Close has no settings and never accepts `markUnmarkedAbsent`, a status, roster or
student list. Ordinary edits/reopen/corrections/delete are not implemented.

All list pagination uses existing defaults: page 1 (1-100000), limit 20 (1-50),
integers only. `status` on session lists is optional OPEN or CLOSED. A list returns
`meta:{page,limit,total,totalPages}`, with totalPages=0 for zero rows. An out-of-range
page has `data:[]` and the actual total. Session lists order startsAt DESC/id DESC;
roster orders membership joinedAt ASC/id ASC; student history orders meeting startsAt
DESC/sessionId DESC. Counts and page rows share one transaction.

## Meeting, roster and closing policy

Creation requires an ACTIVE owned classroom and inserts no attendance records.
Unique `(classroomId,startsAt)` prevents duplicate meetings on repeated submissions.
The same title after trimming at the same stored instant returns the existing
session unchanged, including if already CLOSED, without another audit. Both new
and repeated successful creates return 201. A different title for that instant
returns 409; use a distinct meeting time for a distinct meeting. A repeated create
in an archived classroom remains 409. UTC-equivalent fractional timestamps deduplicate.

The teacher roster is **live current membership**, not an enrollment snapshot:
ACTIVE membership, ACTIVE user, STUDENT role. Removed/inactive identities are not
listed or markable; a guessed student ID outside the class returns 404. New members
appear unmarked. Current eligible members without a record have `record:null`.
Render that as "unmarked"; never infer ABSENT. Summary counts cover the entire
current roster, independently of the requested page:

`total = unmarked + present + absent + late + excused`.

Roster and summary remain live even after closing. Enrollment/removal/account-state
changes can alter those counts; they are not a historical class population report.
Existing records are retained when membership or account state changes. Student
history still returns their own recorded marks after removal/class archival.

Marking requires an OPEN session in an ACTIVE owned class. It atomically upserts
one record per `(sessionId,studentId)`, retaining createdAt and updating markedById /
updatedAt. Repeated marks never produce duplicate rows; the latest serialized
successful mark wins. Clients should use the returned record or refresh detail.

Close is allowed for an owned OPEN session even if the class was archived. It sets
CLOSED/closedAt and **does not insert or change any attendance record**. Repeated
close returns the same session/timestamp without another close audit. CLOSED is
read-only: all subsequent ordinary marks return 409, including attempts to mark a
previously unmarked member. Archived classes remain readable to their owner, but
cannot create or mark; closing existing work is allowed. No implicit absences or
background attendance processing exists.

## Response fields and examples

Success envelope: `{success:true,message:"Request completed successfully",data}`.
Paginated lists add top-level meta. `X-Request-ID` carries the request identifier;
errors also include requestId in the body. All timestamps serialize as UTC ISO.

Session fields: `id,classroomId,createdById,title,startsAt,status,closedAt,createdAt,
updatedAt`. Session list items add `classroom:{id,name}`. No code/hash, roster or
student identity is fetched for session lists.

Record fields: `sessionId,studentId,status,note,markedById,createdAt,updatedAt`.
Roster items: `{student:{id,displayName},record:<record or null>}`. No email, password,
tokens, profile or Learning/assignment identifiers appear.

Create example (illustrative only):

```json
{"title":"Monday vocabulary meeting","startsAt":"2026-10-19T08:00:00.000Z"}
```

Detail example (illustrative IDs/timestamps; one unmarked member):

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {
    "session": {
      "id": "meeting-id",
      "classroomId": "classroom-id",
      "createdById": "teacher-id",
      "title": "Monday vocabulary meeting",
      "startsAt": "2026-10-19T08:00:00.000Z",
      "status": "OPEN",
      "closedAt": null,
      "createdAt": "2026-10-19T07:00:00.000Z",
      "updatedAt": "2026-10-19T07:00:00.000Z"
    },
    "summary": {"total":1,"unmarked":1,"present":0,"absent":0,"late":0,"excused":0},
    "roster": {
      "items": [{"student":{"id":"student-id","displayName":"Illustrative learner"},"record":null}],
      "meta": {"page":1,"limit":20,"total":1,"totalPages":1}
    }
  }
}
```

Mark example: `{"status":"LATE","note":"Arrived after the start."}`. A later
`{"status":"PRESENT"}` preserves that note; `{"status":"PRESENT","note":null}`
clears it. A note is shared with the student; do not enter third-party private data.

Student history items have only `status,note,createdAt,updatedAt` and
`session:{id,title,startsAt,status,closedAt,classroom:{id,name}}`. The authenticated
student is resolved on the server. It is a list of recorded marks, not every meeting
or inferred absence, and includes both OPEN and CLOSED meeting records. No other
student or marker/creator identity is included. Unknown `studentId` query fails 400.

Empty student history/session list:

```json
{"success":true,"message":"Request completed successfully","data":[],"meta":{"page":1,"limit":20,"total":0,"totalPages":0}}
```

## Errors and audit

| HTTP / code | Meaning |
| --- | --- |
| 400 VALIDATION_ERROR | Invalid ID, title/time, status, note, pagination, unknown body/query field. Details expose safe field/code/message only. |
| 401 UNAUTHORIZED | Missing/invalid/expired token or inactive identity. |
| 403 FORBIDDEN | Wrong role, rejected Origin or cross-site write. |
| 404 NOT_FOUND | Missing/foreign classroom/session or ineligible student target. |
| 409 CONFLICT | Mark CLOSED session; create/mark in archived class; conflicting meeting at the same class/time; bounded transaction contention exhausted. |
| 500 / 503 | Existing sanitized internal/unavailable errors, including disabled auth. |

Safe example:

```json
{"success":false,"message":"Resource not found","error":{"code":"NOT_FOUND","details":[]},"requestId":"attendance-request"}
```

Attendance reuses existing trusted-Origin write protection; current rate limits are
specific to auth/join routes, so no unrelated global limiter is invented. No request
body, note, roster, credential or student details enter logs/audit metadata.
`attendance.create`, `attendance.mark`, `attendance.close` audit actor/action and
AttendanceSession target ID in the same transaction as the mutation. The record
stores trusted markedById and timestamps. An audit failure rolls back the write.
Short Serializable transactions retry P2002/P2034 at most three executions, then
return safe 409. Concurrent close and mark either commit the mark before close or
reject it; no write is accepted after the closed state is observed.

## Database and verification boundary

Migration `20261019040000_attendance` adds AttendanceSession, AttendanceRecord,
AttendanceSessionStatus and AttendanceStatus with User/Classroom backrelations.
It adds class/status/time and student/history indexes, class/time uniqueness and a
session/student composite primary key. Five RESTRICT/CASCADE foreign keys preserve
history. Existing eight migrations and other domain data are unchanged; no seed.

Applied only on isolated loopback database
`vocastep_learning_engine_test_29a0b8e74c12`, verified MariaDB 10.4.32. Shared
`vocastep_dev` is not migrated for this task. The guarded native suite passed 38/38
including three actual Attendance HTTP/auth/Prisma scenarios and exact-fixture
cleanup; offline unit/HTTP checks are separately labeled in
[IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md). No browser or Oracle MySQL 8.4
verification is claimed. Root validation stops at pre-existing frontend formatting
issues, outside this backend scope. A data-preserving development migration rollout
is required separately before using new routes against shared development data.

# Teacher Reports API and reporting rules

Prompt 31A adds read-only reports over the existing Classroom, Assignment,
Attendance and Learning models. It does not add a learning engine, seed, migration,
export endpoint or frontend. Related contracts: [classrooms](./CLASSROOM_API.md),
[assignments](./ASSIGNMENTS_API.md), [attendance](./ATTENDANCE_API.md),
[learning](./LEARNING_API.md), [learner progress](./LEARNER_PROGRESS_API.md).

## Routes and authorization

All routes below include the existing `/api/v1` prefix. The existing `classrooms`
resource convention is retained instead of introducing `/teacher/classes` aliases.

| Method/path                                                | Query DTO                | Successful `data`       |
| ---------------------------------------------------------- | ------------------------ | ----------------------- |
| GET `/teacher/reports/overview`                            | `ReportOverviewQueryDto` | `ReportSummaryDto`      |
| GET `/classrooms/:classroomId/reports/summary`             | `ReportPeriodDto`        | `ReportSummaryDto`      |
| GET `/classrooms/:classroomId/reports/students`            | `ReportPageDto`          | `ReportStudentDto[]`    |
| GET `/classrooms/:classroomId/reports/students/:studentId` | `ReportPeriodDto`        | `ReportStudentDto`      |
| GET `/classrooms/:classroomId/reports/assignments`         | `ReportPageDto`          | `ReportAssignmentDto[]` |
| GET `/classrooms/:classroomId/reports/attendance`          | `ReportPageDto`          | `ReportAttendanceDto[]` |
| GET `/classrooms/:classroomId/reports/learning`            | `ReportLearningQueryDto` | `ReportLearningDto[]`   |

`AuthEnabledGuard`, `AccessTokenGuard` and the existing `TeacherGuard` enforce
authentication and the current database identity's **TEACHER** role. STUDENT and
ADMIN receive 403, with no Admin bypass. Token role claims cannot grant access.
The repository checks class ownership in the same Repeatable Read transaction
used for aggregation. Foreign and nonexistent classrooms both return 404.
Individual learner reports also require current ACTIVE membership and an
ACTIVE/STUDENT user; foreign, removed, inactive and nonexistent learners all
return 404. Reports return `Cache-Control: no-store` and `X-Request-ID`.

Overview without `classroomId` includes only the caller's ACTIVE classrooms.
An explicitly selected owned classroom may be archived. No caller-supplied
`teacherId`, `studentId` query, role, score or scope override is accepted.
Path IDs and optional query IDs use `[A-Za-z0-9_-]{1,30}`. Unknown query fields
are rejected, including pagination on non-paginated routes.

## Filters, dates and pagination

| Parameter     | Availability       | Meaning                                              |
| ------------- | ------------------ | ---------------------------------------------------- |
| `from`        | All routes         | Inclusive UTC start                                  |
| `to`          | All routes         | Exclusive UTC timestamp, or inclusive whole UTC date |
| `classroomId` | Overview only      | One owned classroom, including archived              |
| `page`        | Four list routes   | Integer 1–100000, default 1                          |
| `limit`       | Four list routes   | Integer 1–50, default 20                             |
| `level`       | Learning list only | One of PRE_A1, A1, A2, B1, B2, C1, C2                |
| `topicId`     | Learning list only | Exact topic ID within the already authorized data    |

Accepted dates are valid `YYYY-MM-DD`, or UTC ISO timestamps ending `Z` with
seconds and optional 1–3 fractional digits. Numeric offsets, local times and
invalid calendar dates are rejected. `from=2026-01-01&to=2026-01-31` means
`[2026-01-01T00:00:00.000Z, 2026-02-01T00:00:00.000Z)`.
`to=2026-02-01T00:00:00Z` is exclusive without a day added.

The effective window must increase and be at most 366 days. Without dates it is
the preceding 30 × 24 hours ending at request time. With only `from`, the end is
30 days after it; with only `to`, the start is 30 days before the converted end.
Future windows are permitted, but future events are excluded using `asOf`.
One UTC `asOf` timestamp is captured per request; it is not a historical
snapshot selector. Current roster, grants and outcomes can change old-period
reports. All returned dates are ISO strings ending `Z`.

Every summary/detail and each list row has:

```json
{
  "period": {
    "from": "2026-01-01T00:00:00.000Z",
    "toExclusive": "2026-02-01T00:00:00.000Z",
    "asOf": "2026-10-19T00:00:00.000Z",
    "timezone": "UTC"
  }
}
```

List aggregation happens **before** pagination. Ordering is fixed:
students by ID ascending; assignments by publishedAt descending then ID
descending; attendance by startsAt descending then ID descending; learning
by the seven-level order above, topic ID ascending, then the fixed five-activity
order. There is no free-form sort or search. Count and rows share a consistent
transaction snapshot. Pages beyond the last page return `[]` with the actual
total; empty totals have `totalPages: 0`. Separate requests use live snapshots,
so concurrent roster/content changes can move page boundaries.

## Attribution and metrics

### Roster and eligible assigned work

`learnerCount` counts distinct current ACTIVE class memberships whose users
are ACTIVE/STUDENT, regardless of period. Overview deduplicates a learner who
belongs to multiple owned classes.

Assigned work must be owned by the same teacher, PUBLISHED or ARCHIVED, with
non-null `publishedAt <= asOf`, and granted by either a current ACTIVE classroom
target or a direct student target for a current eligible member. DRAFT assignments
and another teacher's assignments never enter reports, even if an inconsistent
target points at the caller's class. Duplicate direct/class grants are one
`(assignmentId, studentId)` recipient. An archived class no longer supplies a
classroom grant, matching live assignment eligibility; a surviving direct grant
can still qualify. Archived assignments remain reportable through those grants.

Assignments list also includes eligible classroom-targeted assignments with zero
current recipients (for example an empty ACTIVE class). Direct assignments with
no current eligible recipient are outside class scope. The list's total counts
assignments, not recipients.

There is no class ID on a LearningSession. Assigned learning is attributed via
the above teacher-owned assignment and current recipient eligibility. Direct
student work can therefore appear in more than one owned class containing that
learner. Class totals are not additive. Overview deduplicates recipient pairs
and their learning runs. Self-study (`assignmentId = null`) cannot be reliably
attributed to a class; it is excluded and summary explicitly returns:

```json
{
  "selfStudy": {
    "availability": "UNAVAILABLE",
    "reason": "SELF_STUDY_NOT_CLASS_ATTRIBUTABLE"
  }
}
```

### Assignment metrics

Assignment cohort is selected by **publishedAt in the period**. Completion and
scores use all eligible linked runs started by `asOf`, including completions
after the selected period. These are current outcomes for that publication
cohort, not an event count or a historical deadline snapshot.

- `recipients`: number of eligible assignment/learner pairs.
- `completed`: pairs with at least one run whose persisted status is COMPLETED,
  completedAt is non-null and no later than `asOf`, completedActivities equals
  five, and all five distinct activity types have a completed attempt by `asOf`.
  Merely starting a session does not qualify. Multiple runs never increase the
  pair's completion count.
- `overdue`: pairs with dueAt no later than `asOf` and **no qualifying completed
  run**. This follows `assignmentProgress`: even a late completion removes the
  current overdue flag. There is no late-submission or completed-on-time metric.
- `completionPercent`: `100 * completed / recipients`, null for no recipients.
- `scoredRecipients`: completed pairs with at least one valid scored run.
- `averageBestPercent`: arithmetic mean of each scored pair's best unrounded
  run percentage; null when none qualify. Unscored recipients are excluded.

For each activity in a run, the first **completed** attempt by attemptNumber is
used, so an earlier abandoned attempt is skipped and a later improved retry
cannot inflate the frozen run result. All five first-completed scores and
maxScores must be non-null, maxScore 5–20, score 0–maxScore, and their score sum
must equal `LearningSession.totalScore`. Invalid/inconsistent score records
produce no score, while a structurally completed run can still count complete.
Percentages compare unrounded values and are rounded only on output to two
decimal places. This uses persisted attempt results already scored from first
answers by the learning engine; no raw answer or client-supplied score is read.

### Attendance metrics

Attendance cohort is selected by **meeting startsAt in the period and <= asOf**.
OPEN and CLOSED meetings are included; closing does not mark absences.
Each current eligible member supplies one opportunity per meeting starting at
or after their current membership's joinedAt. Meetings before joining are
excluded from that learner's opportunities. Rejoining uses the current joinedAt.

`opportunities`, `present`, `late`, `absent`, `excused`, `unmarked` are real queried
counts. No AttendanceRecord means `unmarked`, never absent. Rate is
`100 * (present + late) / (present + late + absent)`, excluding excused and
unmarked from both numerator and denominator; zero denominator returns null.
`sessions` in summaries counts all eligible meetings, including ones with no
roster opportunities. Thus a student-scoped opportunity count can be zero even
though a class meeting exists. Attendance list contains one row per meeting.
Overview counts actual class meeting/member opportunities; it does not deduplicate
distinct meetings just because the learner belongs to multiple classes.

### Learning metrics

Learning cohort is selected by **run startedAt in the period and <= asOf**,
only for the attributable assigned work above. Its assignment may have been
published outside the period. Outcomes use attempts/completions through `asOf`.
This cohort deliberately differs from the assignment publication cohort.

`startedRuns` counts actual runs (including active or abandoned), `completedRuns`
counts structurally complete runs, and `scoredRuns` counts complete runs passing
the frozen-score checks. `totalScore` and `maxScore` sum only valid scored runs;
`accuracyPercent` is their weighted ratio × 100. Multiple full runs count here,
while assignment completion remains one per recipient pair.

Learning list groups by `(topicId, targetCefrLevel, activityType)`; `level` means
the session's saved target CEFR, not an inferred current content level.
`completedAttempts` counts each run's first completed attempt of that type,
including an otherwise unfinished run. `scoredAttempts` and score sums include
only bounded, non-null score/maxScore records for that activity. This activity
view does not require a valid frozen total for the whole run. Its sums therefore
need not equal complete-run summary totals. Retries never add attempts here.
`accuracyPercent` again uses the summed valid scores/denominators, not a mean of
percentages. A valid topic/level filter with no attributable data returns `[]`;
it does not perform a global lookup disclosing a foreign topic.

## Response shapes and empty/error states

The standard envelope is `{success:true,message:"Request completed successfully",
data:...}`. List envelopes additionally have top-level
`meta:{page,limit,total,totalPages}`. Successful request IDs are in the HTTP
header; error bodies also include `requestId`.

Summary fields are `period`, `classroomCount`, `learnerCount`, `assignments`,
`attendance`, `learning`, `selfStudy`. An empty owned class is a successful
AVAILABLE domain with zero queried counts and null undefined ratios, for example:

```json
{
  "assignments": {
    "availability": "AVAILABLE",
    "recipients": 0,
    "completed": 0,
    "overdue": 0,
    "scoredRecipients": 0,
    "completionPercent": null,
    "averageBestPercent": null
  },
  "learning": {
    "availability": "AVAILABLE",
    "startedRuns": 0,
    "completedRuns": 0,
    "scoredRuns": 0,
    "totalScore": null,
    "maxScore": null,
    "accuracyPercent": null
  }
}
```

A real scored zero is `totalScore:0` and `accuracyPercent:0` when maxScore is
positive. Null does not become a UI zero. A query failure is a sanitized error,
never a successful response with invented zero counts.

| DTO                   | Additional fields beyond the metric definitions above                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `ReportStudentDto`    | `student:{id,displayName}`, period, assignments, attendance (no sessions count), learning                                 |
| `ReportAssignmentDto` | `assignment:{id,title,status,dueAt,publishedAt}`, period, assignment metrics flattened at row root                        |
| `ReportAttendanceDto` | `session:{id,title,startsAt,status}`, period, attendance metrics flattened at row root                                    |
| `ReportLearningDto`   | `topic:{id,title}`, level, activityType, period, completedAttempts, scoredAttempts, totalScore, maxScore, accuracyPercent |

Example empty page (same shape for all four lists):

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

Empty pages have no row-level period object. Clients needing the effective
default period can request the summary with identical dates.

| Status/code                 | Meaning                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| 400 `VALIDATION_ERROR`      | Invalid DTO, unknown field, invalid ID or period range (`period` field)                          |
| 401 `UNAUTHORIZED`          | Missing/invalid/expired authentication                                                           |
| 403 `FORBIDDEN`             | Current authenticated role is not TEACHER                                                        |
| 404 `NOT_FOUND`             | Missing or inaccessible class/current eligible learner                                           |
| 500 `INTERNAL_SERVER_ERROR` | Unexpected failure, including raw persistence failures; no driver details exposed                |
| 503 `SERVICE_UNAVAILABLE`   | Authentication/configuration or dependency unavailable when surfaced by existing guards/services |

Error example: `{ "success": false, "message": "Resource not found", "error":
{ "code": "NOT_FOUND", "details": [] }, "requestId": "report-example" }`.
Swagger at the existing enabled `/api/docs-json` describes all seven routes,
bearer auth, query/path DTOs, typed response schemas and sanitized errors.

## Implementation, verification and handoff limits

`apps/api/src/reports/` contains thin controllers, validated DTOs, service metric
projections, typed Swagger schemas and a Prisma repository. Parameterized SQL
CTEs deduplicate recipients, rank attempts and aggregate before pagination.
Each request uses a fixed number of queries, without per-student queries;
list count/rows share Repeatable Read, with 5-second acquisition and 10-second
transaction limits. Existing ownership/assignment/session/attendance indexes
are reused. Large-dataset performance has not been benchmarked; bounded dates
do not bound all-time outcome history for an assignment cohort.

No schema change or migration is required. Historical enrollment/target
snapshots, self-study attribution, on-time completion, weak-word/answer detail,
CSV, comparisons, search and frontend are unsupported by this contract.
No answer keys, responses, snapshots, emails, attendance notes, auth metadata
or media storage keys are selected or returned. Only student ID/displayName
needed by the current class UI are included.

Verification evidence and exact commands are recorded in the Prompt 31A entry
of [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md). Offline HTTP tests use
service/auth doubles; the separate guarded database tests use actual HTTP auth,
Prisma and synthetic persisted fixtures on the isolated local MariaDB target.
Neither is browser E2E evidence. Oracle MySQL 8.4 runtime and dev/browser
verification remain NOT RUN. No dev data is required to consume the contract.

For Gemini: retain explicit loading/error/empty/unavailable states, render null
scores/rates as unavailable, label UTC cohort semantics, and do not sum class
reports to construct overview. Use the overview endpoint. Display current
overdue separately from any future on-time metric; do not relabel it as late
submission. API access must use the established auth client without persisting
tokens in localStorage. Frontend integration is a separate task.

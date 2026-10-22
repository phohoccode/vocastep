# Assignments API — Prompt 28A handoff

Authoritative backend contract for the next frontend task. Base `/api/v1`; existing
bearer auth, active database identity, safe envelope, `X-Request-ID`, strict DTOs and
`Cache-Control: no-store`. Every POST/PATCH requires the configured trusted Origin;
cross-site Fetch Metadata is rejected. No frontend, attendance, notification or
advanced reporting/export is included. Lifecycle/score decision:
[ADR 0002](./decisions/0002-assignment-lifecycle-retries-and-results.md).

## Roles, ownership and exact routes

TEACHER manages only assignments whose teacherId is their authenticated user ID.
Ownership is in every management read/mutation/results database predicate. Foreign
and missing resources share 404. STUDENT uses learner routes; ADMIN gets 403 for
both groups, consistent with classrooms. No impersonation or account provisioning.

| Method | Route | Success | Request |
| --- | --- | --- | --- |
| GET | `/teacher/assignments` | 200, paginated teacher views | `page,limit,status,classroomId,topicId,search` |
| POST | `/teacher/assignments` | 201, teacher view | CreateAssignmentDto below |
| GET | `/teacher/assignments/:assignmentId` | 200, teacher view with targets | No input |
| PATCH | `/teacher/assignments/:assignmentId` | 200, teacher view | Partial CreateAssignmentDto; DRAFT only |
| POST | `/teacher/assignments/:assignmentId/publish` | 200, teacher view | Empty body or `{}` |
| POST | `/teacher/assignments/:assignmentId/archive` | 200, teacher view | Empty body or `{}` |
| GET | `/teacher/assignments/:assignmentId/results` | 200, paginated recipient summaries | `page,limit` |
| GET | `/learner/assignments` | 200, paginated deduplicated learner views | `page,limit` |
| GET | `/learner/assignments/:assignmentId` | 200, own learner view | No input |
| POST | `/learner/assignments/:assignmentId/start` | 200, existing Learning session view | `{}` or `{retry:true}` |

Lists use existing integer pagination: page default 1, 1–100000; limit default 20,
1–50. Teacher assignment order is createdAt DESC/id DESC; learner assignment order
publishedAt DESC/id DESC. Teacher results order student ID ASC. Empty/out-of-range
pages have `data:[]` and actual totals; totalPages is 0 when empty. Teacher status
filter is DRAFT/PUBLISHED/ARCHIVED; classroom and topic IDs are exact filters; search
is a trimmed literal title substring, max 100, with SQL wildcard characters escaped.
Foreign classroom filters disclose nothing and return an empty owned result set.
IDs are 1–30 ASCII letters/digits/underscore/hyphen. Unexpected list/detail query
fields are rejected. Collection results use one transaction for count/page.

## Request DTOs and validation

### Teacher topic picker (07I-A integration clarification)

Reuse `GET /api/v1/topics?page=1&limit=50`; this is the existing public catalogue,
also available to Teachers. Do not call `/admin/topics` as a Teacher. No new route
or role grant is required. Optional `level` filters the seven product enum values;
**omit it to browse all levels**. Do not send an empty/null level or `status`.
Optional trimmed `search` (max 100) matches literal title/description substrings.
Pagination is page 1–100000, limit 1–50 (defaults 1/20). Continue through
`meta.totalPages`, or expose server paging/search; page 1 is not the full catalogue.
Order is displayOrder ASC, title ASC, id ASC, with count/page in one transaction.

The response uses `{success:true,message:"Topics retrieved",data:[...],meta}`.
Each topic has `id,slug,title,description,level,publishedAt,cover`; `level` is
`{code,label,sortOrder,description}` derived from persisted `Topic.cefrLevel`.
Use selected `topic.level.code` as `targetCefrLevel` in the assignment body.
Before a topic is selected, CEFR is unset in the UI; never invent A1. A Topic and
VocabularySense each have a required, non-null CEFR enum. Different senses of an
entry can have different levels, but publishing a Topic requires every linked
sense to match that Topic's single level. There is no ambiguous-level response
state in this schema. Assignment views use `topic.cefrLevel` instead of the
catalogue's `level.code`; these are intentionally different DTOs for the same value.

The catalogue contains only PUBLISHED Topics with non-null, nonfuture publishedAt.
It does **not** promise current publication quality or five-activity readiness,
and has no `status`, `canPublish` or `learningReady` response field. An empty
`200` with `data:[]`/`total:0` means no published Topics match the query; it does
not prove the whole editorial database is empty. Drafts remain allowed by the
existing assignment create/edit policy when their ID is known, but are not
exposed by this public catalogue. Publishing assignments still revalidates the
editorial gate; starting learning additionally checks safe activity generation.
Do not auto-publish, approve media, or relax these gates to populate a picker.

Client loading, empty and error states must be separate. Clear loading after both
success and failure, display an explicit no-match/empty message for successful
empty pages, preserve API failures for retry, and do not label an error as loading.
Catalogue query errors return 400 VALIDATION_ERROR (including limit=100); database
errors remain sanitized 500 rather than an invented empty success. The catalogue
requires no auth; protected assignment/classroom reads still require active Teacher
identity and writes require trusted Origin. Failure of a classroom request joined
with the catalogue request must not be misreported as the catalogue loading forever.

CreateAssignmentDto:

| Field | Rule |
| --- | --- |
| `title` | Required trimmed string, 1–160 characters. |
| `instructions` | Optional/null trimmed string, max 2000. |
| `topicId` | Required opaque existing topic ID. |
| `targetCefrLevel` | Required existing enum PRE_A1, A1, A2, B1, B2, C1, C2; exact topic level equality. |
| `dueAt` | Optional/null ISO date-time ending Z; strictly valid and strictly future on create/edit/publish. Stored UTC DATETIME(3). |
| `maxRuns` | Optional integer 1–5; default 1. Includes abandoned runs. |
| `passPercent` | Optional/null integer 0–100; default null. Does not change completion criteria. |
| `classroomIds` | Optional array of unique IDs, max 50, default []; all must be ACTIVE classrooms owned by the teacher. |
| `studentIds` | Optional array of unique IDs, max 100, default []; each must be an ACTIVE STUDENT in at least one ACTIVE classroom owned by the teacher at create/edit/publish time. |

Patch accepts any subset with the same validation; omitted fields are preserved.
Arrays replace that target set atomically; `[]` clears it while DRAFT. Null clears
only instructions, dueAt or passPercent. Null is rejected for other fields. Empty
patch is permitted, still validates current settings/targets and records an update
audit. Targets may be empty in a draft; publication requires at least one target.
Duplicate IDs fail validation, and composite database keys independently prohibit
duplicates. Invalid/foreign target sets return 404 atomically, with no partial update
or audit. Unknown teacherId/student identity/role/status/score/owner fields are
rejected. `studentIds` is a validated recipient-selection field, never caller identity.

Example draft body (illustrative IDs only):

```json
{
  "title": "Practise everyday words",
  "instructions": "Complete all five activities.",
  "topicId": "topic-id",
  "targetCefrLevel": "A1",
  "dueAt": null,
  "maxRuns": 2,
  "passPercent": 80,
  "classroomIds": ["owned-class-id"],
  "studentIds": []
}
```

## Publication, grants and revocation

DRAFT is private. Creation/edit requires existing topic and exact level but permits
unpublished topics; publish revalidates every target and due date, then requires
PUBLISHED/nonfuture topic and the existing PublicationService quality/media gate.
Missing/unapproved media cannot be bypassed by a topic's status flag. Assignment
publication never publishes a topic or approves assets. Published settings and
targets are immutable; create a separate assignment for different requirements.
Archive accepts draft or published work, is idempotent, and cannot be undone here.

Learner visibility is PUBLISHED assignment, active TEACHER owner, and either:

- Current ACTIVE membership in an ACTIVE targeted class; or
- An explicit direct student target.

Class membership is **live**, not snapshotted. Joining later grants access; teacher
removal/class archival revokes that class grant immediately. A direct target remains
independent after class removal, because it was explicitly assigned to that student.
Multiple class/direct grants produce one assignment/recipient. No arbitrary student
search/roster access is added. Teacher result recipients use the same current grants;
removed class-only recipients disappear, while their stored history remains intact.
Archive revokes learner assignment and linked generic Learning read/write access.
The owner can still view archived results for currently entitled recipients.

## Learning, due dates, retries and completion

Start uses the existing LearningService in the same Serializable transaction:

1. Validate current entitlement and due date.
2. Resume an active assignment run, including when `retry:true` is sent twice.
3. With no active run and prior history, ordinary `{}` returns the latest terminal
   run (result/recovery), without creating another run.
4. A new full run after terminal history requires `retry:true` and runsStarted below
   maxRuns. All persisted runs, including ABANDONED, consume budget.
5. New run generation reuses existing published-topic/level/content snapshot, media,
   shuffled questions, fixed activity order, answer validation and scoring.

Self-study uses its unchanged learner/topic active key. Assigned runs have a distinct
learner/assignment active key and nullable LearningSession.assignmentId relation, so
two assignments or self-study on the same topic cannot share a run accidentally.
Concurrent starts/retries resume one active run rather than consuming two runs.
No caller-supplied assignmentId is accepted by generic `POST /learning/sessions`.

Continue through existing [Learning API](./LEARNING_API.md) routes using the returned
session ID. Every generic Learning session/attempt read and write rechecks assignment
entitlement inside its transaction; an old URL/token cannot bypass removal/archive.
Assigned activities cannot be retried after that activity completes, including during
an otherwise active run. Full-run retry is the only assignment retry; self-study's
existing activity retry behavior stays intact. Answers, response counters and first
response correctness rules remain the Learning API's authority.

At or after dueAt all assignment starts/resumes and linked Learning writes return
409; entitled reads of saved results remain permitted. New late work is not accepted.
Archived or revoked work returns 404, independently of deadline. Use existing
abandon only before the deadline while entitled; it preserves history and consumes
that run. Content changes retain the existing stale-content conflict behavior.

Completion requires persisted COMPLETED run, completedAt, completedActivities=5 and
a COMPLETED attempt for all five fixed activities. Per-run score is the existing
frozen totalScore, verified against the sum of first-completed-activity scores;
denominator sums those first attempts' maxScore. Missing/inconsistent metrics return
null, never invented percentages. Report the highest unrounded percentage across
completed runs, tie-breaking by earlier completion then ID. Display percentage is
rounded to two decimals; pass threshold uses unrounded percentage. Completion does
not require passing. No separate submission/score record or score-write API exists.

## Response DTOs and envelopes

All success bodies contain `success:true,message,data`; paginated responses add
`meta:{page,limit,total,totalPages}`. These controllers use the existing default
message `Request completed successfully`. Request IDs are in X-Request-ID and error
bodies. Swagger has typed DTO/envelope schemas for each route.

Teacher view fields: Assignment scalar `id,teacherId,topicId,title,instructions,
targetCefrLevel,dueAt,maxRuns,passPercent,status,publishedAt,archivedAt,createdAt,
updatedAt`; plus `topic:{id,slug,title,cefrLevel}`,
`classroomTargets:[{classroomId,classroom:{id,name,status}}]`, and
`studentTargets:[{studentId,student:{id,displayName}}]`. No email, credentials, code
hashes, session keys, answers or content snapshots are included.

Learner view fields: `id,title,instructions,topic,targetCefrLevel,dueAt,maxRuns,
passPercent,publishedAt,progress,latestSessionId`. It contains no target list or
other student identity. latestSessionId is the current student's latest run only.
Start returns the existing Learning session view, with own activity/attempt IDs and
permitted score summaries, not answer keys; it is not a learner-assignment view.

ProgressDto:

```json
{
  "state": "COMPLETED",
  "isOverdue": false,
  "runsStarted": 2,
  "completedRuns": 2,
  "mayStart": false,
  "mayRetry": false,
  "bestScore": 25,
  "maxScore": 25,
  "percent": 100,
  "passed": true,
  "completedAt": "2026-10-19T00:00:00.000Z"
}
```

state is COMPLETED if any qualifying completed run exists; otherwise IN_PROGRESS
if an active run exists; otherwise AVAILABLE. isOverdue is a separate boolean,
true only if the deadline passed with no completed run. completedAt is earliest
completion, not necessarily the best-score run. passed is null without a threshold
or reliable score. mayStart/mayRetry are false after deadline or for archived/draft
work; mayRetry also requires prior terminal work and remaining maxRuns budget.
Completion can coexist with an active full-run retry. Use latestSessionId to resume
or show the latest result; use progress for assignment status/best score.

Teacher results item: `{student:{id,displayName},progress}`. This endpoint is a
recipient summary, not an answer/export endpoint; it never exposes student session,
attempt or question IDs, raw answers or keys. An empty result page:

```json
{"success":true,"message":"Request completed successfully","data":[],"meta":{"page":1,"limit":20,"total":0,"totalPages":0}}
```

| Status/code | Meaning |
| --- | --- |
| 400 VALIDATION_ERROR | Invalid/unknown DTO field, duplicate target IDs, malformed date/level/pagination; submitted values are hidden. |
| 400 BAD_REQUEST | Past date; level mismatch; missing publication target; unpublished/future/unsuitable topic. No private quality metadata is leaked. |
| 401 UNAUTHORIZED | Missing/invalid/expired token or inactive identity. |
| 403 FORBIDDEN | Wrong role, rejected Origin/Fetch Metadata. |
| 404 NOT_FOUND | Missing/foreign assignment, invalid/foreign target, missing topic, revoked/unassigned/draft/archived learner access. |
| 409 CONFLICT | Edit/publish wrong lifecycle; due date reached; exhausted retry budget; forbidden activity retry; content changed; bounded contention exhausted. |
| 422 UNPROCESSABLE_ENTITY | Existing LearningService cannot generate safe activities from current published content. |
| 500 / 503 | Existing sanitized internal/unavailable envelopes. |

```json
{"success":false,"message":"Resource not found","error":{"code":"NOT_FOUND","details":[]},"requestId":"assignment-request"}
```

## Persistence, audit and verification boundaries

Migration `20261019030000_assignments` adds Assignment, AssignmentClassroomTarget,
AssignmentStudentTarget and nullable LearningSession.assignmentId plus index/FK.
It preserves old self-study rows, seven historical migration files, MySQL provider,
existing User/CefrLevel and UTC conventions. Seven new RESTRICT/CASCADE foreign keys
preserve history; unique target composite keys prevent duplicates. No seed, account,
duplicate score store or deployment change is introduced.

Create/edit/publish/archive plus audit run atomically in short Serializable Prisma
transactions. Audit contains actor/action/assignment IDs only; no instructions,
recipients, request body or answers. Publish failure creates no success audit.
Transient P2002/P2034 retries are bounded to three executions and return safe 409.
No transaction spans frontend work or external media requests.

Applied/tested only on isolated MariaDB 10.4.32 target
`vocastep_learning_engine_test_28a4ba7d51c0`; never migrate/reset shared vocastep_dev
to run tests. Actual verification results and fixture cleanup appear in the Prompt
28A record in [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md). Oracle MySQL 8.4
and real browser integration remain unverified. Full workspace validation currently
stops at 12 pre-existing frontend Prettier issues; frontend is outside this task's
allowed scope. No claim of a green root pipeline or browser tests follows from API
unit/HTTP/native DB verification.

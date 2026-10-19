# Learner Dashboard and Progress API — Prompt 25A

Backend contract for Gemini 25B. All routes use `/api/v1/learner`, the existing
success interceptor, safe exception filter and `X-Request-ID`. Every route requires
auth enabled, a bearer access JWT and the **current active database STUDENT** role.
Signed role claims do not override the database identity. No caller `userId`,
role, score or completion field is accepted. Successful reads use
`Cache-Control: no-store`; no route writes sessions/progress or updates timestamps.

## Routes and validation

| GET route | Query | Data |
| --- | --- | --- |
| `/dashboard` | None; unknown fields rejected | `summary` and at most five `recentSessions` |
| `/sessions` | `page`, `limit` | Paginated own session summaries |
| `/progress` | Optional `level`, plus `page`, `limit` | Canonically ordered `levels` and paginated `topics` |
| `/review-words` | `page`, `limit` | Paginated distinct vocabulary senses with first-response errors |

Pagination reuses `PaginationDto`: page defaults to 1, integer 1–100000; limit
defaults to 20, integer 1–50. Arrays, fractions, negative/zero, empty and nonnumeric
values fail validation. Pages beyond the last return an empty collection with the
actual total. `meta` is `{page,limit,total,totalPages}`; totalPages is zero when
total is zero. For `/progress`, metadata applies only to `data.topics`; level
summaries include all matching history, independently of the topic page.

`level` uses existing API codes `PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.
The prompt's suggested display spelling `Pre-A1` is **not** a new wire enum:
use `PRE_A1`, whose display label is `Pre-A1`. Omitted filter returns all seven
levels, including empty ones; a filter returns exactly that one level. Other
query properties are rejected, including pagination on `/dashboard` and a level
filter on `/sessions` or `/review-words`.

## Visibility, grouping and metrics

Only the authenticated learner's sessions attached to a **currently PUBLISHED,
nonfuture topic** participate, consistently across all four reads. Draft,
archived, unpublished and future topics are excluded from counts, history and
review. Thus visibility changes can reduce totals. This is a current visible
learning view, not a complete historical export. Existing owner-only Learning
session/review routes retain their historical behavior.

Topic titles/slugs are current published metadata, never the private snapshot.
Topic/level progress groups by `(topicId, LearningSession.targetCefrLevel)`, retaining
the original run's target even if an editor later changes the topic's level.
`topic.level` is that persisted target; a review word's own `level` is the current
published sense level. Level metadata has exactly the existing CEFR catalog shape
`{code,label,sortOrder,description}`. A target is not assessed proficiency.

| Metric | Meaning |
| --- | --- |
| `hasActivity` | At least one visible persisted session exists |
| `startedSessions` | All visible own sessions, regardless of lifecycle status |
| `activeSessions`, `completedSessions`, `abandonedSessions` | Counts of their exact persisted ACTIVE/COMPLETED/ABANDONED status; unfinished/abandoned runs never count as completed |
| `completedActivities` | Sum of persisted session completedActivities; distinct activity types per run, including work completed in an unfinished/abandoned run; retries do not add activity types |
| `startedTopics` | Distinct visible topic IDs in the scope; a topic counts once in dashboard summary and once in each applicable target-level group |
| `completedTopics` | Distinct topic IDs with at least one COMPLETED run in the scope; repeated completed runs do not inflate it |
| `topicCompletionPercent` | `100 * completedTopics / startedTopics`, rounded to two decimals; **null** when none started. This is completion among started topics, not coverage of the catalog, mastery or CEFR proficiency |
| `scoredCompletedSessions` | Completed sessions whose persisted first-completed-attempt results supply a consistent final score and denominator |
| `totalScore`, `maxScore` | Sums for COMPLETED sessions only. Both **null** if no completed runs or any completed run lacks a verifiable final result |
| `accuracyPercent` | `100 * totalScore / maxScore`, rounded to two decimals. Weighted by questions, not an average of percentages. **null** with no verifiable full denominator; a genuine zero score yields **0**, not null |
| `lastActivityAt` | Latest persisted session lastActivityAt in scope, or null; reads never touch it |

Scoring follows [LEARNING_API.md](./LEARNING_API.md): first response per question,
then the **first COMPLETED attempt per activity** (lowest attemptNumber with that
status). An abandoned first attempt does not block a later first completed one.
All five initial completed activity results must exist, each maximum 5–20 with a
valid score; their sum must match persisted session totalScore and the session
must have completedAt and five completedActivities. Otherwise final score fields
remain null. Later practice retries never replace/inflate the initial total.
Submitted activities from unfinished sessions contribute completedActivities but
not final session accuracy. No provisional answer correctness is read for metrics.

Recent-session order is `lastActivityAt DESC, id DESC` (including last retry
activity on a completed run). `/dashboard` takes five; `/sessions` provides the
same summaries with pagination. Ties are deterministic; page-number pagination
can shift when another request legitimately writes a learning event. A summary
contains no question, option, answer, attempt key, user ID or snapshot.

## Review-word integrity and limits

The existing foreign keys `AnswerRecord → LearningQuestion.senseId →
VocabularySense.entryId` are sufficient. **No schema change/migration** is needed;
no inference from `prompt`, `answerKey` or free-form JSON is performed.

Include only persisted `responseNumber = 1 AND isCorrect = false`, belonging to
the learner's first COMPLETED attempt for that session/activity. Never include
IN_PROGRESS/ABANDONED attempts, later numbered responses or later completed
practice retries. The session itself may be ACTIVE/ABANDONED if its relevant
activity was submitted. Correcting response 2 does not erase the initial error;
a first-correct response followed by a wrong response does not add an error.

Deduplicate by senseId, not spelling: different meanings remain separate.
`incorrectFirstAnswers` counts matching question records across initial submitted
activities/runs, not response count. `lastIncorrectAt` is their latest first-answer
submittedAt, **not** activity completion time. Each word returns distinct visible
topic/target-level associations actually present in those mistakes. Both the
current sense and entry must remain PUBLISHED; otherwise omit the word. No image,
audio, media approval metadata or storage URL is returned, so unapproved media
cannot leak through this contract. Normal public vocabulary preview remains the
place to request approved media.

Review order: `lastIncorrectAt DESC, senseId ASC`; topic associations order by
canonical target level, current topic title and ID. Empty review means no eligible
visible first errors, not that the learner has mastered all words. There is no
review scheduling, spaced repetition, automatic clearing or invented mastery.
Streak, XP, studied minutes, catalog completion, recommendations and assessed
proficiency are unavailable here: their semantics/data are not persisted.

## Exact response examples

These are synthetic contract examples, never production-route fixtures. Timestamps
are ISO 8601 UTC. The same metadata/message fields are used at runtime.

`GET /api/v1/learner/dashboard` for no visible activity:

```json
{
  "success": true,
  "message": "Learner dashboard retrieved",
  "data": {
    "summary": {
      "hasActivity": false,
      "startedSessions": 0,
      "activeSessions": 0,
      "completedSessions": 0,
      "abandonedSessions": 0,
      "completedActivities": 0,
      "startedTopics": 0,
      "completedTopics": 0,
      "scoredCompletedSessions": 0,
      "topicCompletionPercent": null,
      "totalScore": null,
      "maxScore": null,
      "accuracyPercent": null,
      "lastActivityAt": null
    },
    "recentSessions": []
  }
}
```

`GET /api/v1/learner/sessions?page=1&limit=20` with one completed run:

```json
{
  "success": true,
  "message": "Learner sessions retrieved",
  "data": [{
    "id": "example-run",
    "status": "COMPLETED",
    "topic": {
      "id": "example-topic",
      "slug": "example-topic",
      "title": "Example topic",
      "level": {
        "code": "A1", "label": "A1", "sortOrder": 1,
        "description": "Build vocabulary for simple everyday needs."
      }
    },
    "startedAt": "2026-10-19T10:00:00.000Z",
    "completedAt": "2026-10-19T10:10:00.000Z",
    "lastActivityAt": "2026-10-19T10:10:00.000Z",
    "completedActivities": 5,
    "totalScore": 24,
    "maxScore": 25,
    "accuracyPercent": 96
  }],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

ACTIVE and ABANDONED runs return their actual status and completedActivities,
with totalScore/maxScore/accuracyPercent null. `completedAt` is null for ACTIVE;
ABANDONED uses its persisted closure timestamp, not proof of completion.
The empty sessions response has `data: []` and zero total/totalPages.

`GET /api/v1/learner/progress?level=PRE_A1` for no activity:

```json
{
  "success": true,
  "message": "Learner progress retrieved",
  "data": {
    "levels": [{
      "level": {
        "code": "PRE_A1", "label": "Pre-A1", "sortOrder": 0,
        "description": "Start with a few familiar everyday words."
      },
      "hasActivity": false,
      "startedSessions": 0, "activeSessions": 0,
      "completedSessions": 0, "abandonedSessions": 0,
      "completedActivities": 0, "startedTopics": 0, "completedTopics": 0,
      "scoredCompletedSessions": 0,
      "topicCompletionPercent": null, "totalScore": null, "maxScore": null,
      "accuracyPercent": null, "lastActivityAt": null
    }],
    "topics": []
  },
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

Populated `topics` items contain `topic` (the same shape as session.topic) plus
all the metrics above, without a redundant level field. No attempt or media data
is added. An unfiltered empty progress response contains seven such empty level
items in canonical order.

`GET /api/v1/learner/review-words` with one eligible sense:

```json
{
  "success": true,
  "message": "Learner review words retrieved",
  "data": [{
    "senseId": "example-sense", "entryId": "example-entry",
    "headword": "apple", "meaningVi": "quả táo",
    "level": {
      "code": "A1", "label": "A1", "sortOrder": 1,
      "description": "Build vocabulary for simple everyday needs."
    },
    "incorrectFirstAnswers": 2,
    "lastIncorrectAt": "2026-10-19T10:01:00.000Z",
    "topics": [{
      "id": "example-topic", "slug": "example-topic", "title": "Example topic",
      "level": {
        "code": "A1", "label": "A1", "sortOrder": 1,
        "description": "Build vocabulary for simple everyday needs."
      }
    }]
  }],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

Empty review is the same envelope/message with `data: []`, total/totalPages 0.
All documented output fields are safe to render to their authenticated owner.
Review vocabulary is post-submit learning material; do not derive game answer
mappings from it. No password hash, refresh session, bearer token, raw response,
correct answer/key, storage key, private snapshot or draft topic is serialized.

## Errors and persistence behavior

- 400 `VALIDATION_ERROR`: invalid query/unknown fields, safe field/code/messages.
- 401 `UNAUTHORIZED`: absent/invalid/expired access JWT or inactive identity.
- 403 `FORBIDDEN`: current database role is TEACHER or ADMIN.
- 503 `SERVICE_UNAVAILABLE`: auth disabled or persistence unconfigured.
- Unexpected database failures use the existing generic 500
  `INTERNAL_SERVER_ERROR`; no driver text/stack is returned.

Example anonymous error (details is always an array):

```json
{
  "success": false,
  "message": "Authentication is required",
  "error": { "code": "UNAUTHORIZED", "details": [] },
  "requestId": "learner-example"
}
```

The matching `X-Request-ID` header is returned. Invalid inbound IDs are replaced
by the existing middleware. GETs do not require write Origin headers; JWT and role
checks remain mandatory. Swagger exposes actual DTOs/success schemas and shared
error responses at the existing development docs endpoint.

The repository uses parameterized Prisma SQL for aggregation (including the
first-completed anti-join), existing session/attempt/question indexes and short
RepeatableRead read transactions. It never executes raw user SQL. Fixed query
counts excluding auth/transaction control: dashboard 2, sessions 2, progress 3,
review 2 for an empty page or 3 with page-wide topic associations. No per-word or
per-session database loop; topic/review pages are bounded. Aggregation scans owned
history; no new index is claimed necessary without production query-plan evidence.

## Verification boundary

Prompt 24A preparation and Prompt 24B's recorded real Chromium/Admin/R2/Learning
PASS are historical evidence in [REAL_LEARNING_E2E.md](./REAL_LEARNING_E2E.md),
including the archived test topic after cleanup. This task does not rerun that
browser journey or establish production/Oracle MySQL compatibility. New unit,
offline HTTP and isolated DB verification are reported separately in
[IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md). Gemini 25B owns dashboard UI
integration and its real-browser verification. No frontend behavior was changed.

For DB tests use the existing [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) learning-test
workflow with a new verified local name and explicit confirmation. This run used
`vocastep_learning_engine_test_cd902acd7942`, loopback:3306 MariaDB 10.4.32.
Child-only `NODE_ENV=test`, `MEDIA_STORAGE_PROVIDER=disabled`, `AUTH_ENABLED=false`
avoid loading development HTTP storage policy into the test bootstrap; fixtures
inject their independent enabled auth. Never edit real `.env` or apply this to
`vocastep_dev` or the retained 24A/24B environment. New fixtures are synthetic
relational records cleaned by exact IDs; no permanent users or R2 objects remain.

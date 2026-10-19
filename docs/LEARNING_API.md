# Learning API — Prompt 09

Base: `/api/v1/learning`. All seven routes require enabled auth, a bearer access JWT and the current active database `STUDENT` identity. Staff must not impersonate a learner. Every POST requires the existing trusted Origin/cross-site checks. Controllers preserve the common success/error envelope and `X-Request-ID`; learning responses set `Cache-Control: no-store`. Swagger documents the typed request/response projections and safe errors.

## Routes and inputs

| Method | Path under `/learning` | Input | Result (200) |
|---|---|---|---|
| POST | `/sessions` | `{ topicSlug, targetLevel? }` | Create or resume own active topic run. |
| GET | `/sessions/:sessionId` | None | Own session summary and ordered activity availability/history. |
| POST | `/sessions/:sessionId/activities/:activityType/attempts` | Empty or `{}` | Resume the same in-progress attempt or persist a fresh eligible attempt and its complete question set. |
| GET | `/attempts/:attemptId` | None | Own stable prompts/responses while in progress; review after completion. |
| POST | `/attempts/:attemptId/answers` | `{ answers: [{ questionId, response, responseNumber, responseTimeMs?, audioReplayCount? }] }` | Receipt `{ attemptId, accepted: [{ questionId, responseNumber }] }`; no correctness. |
| POST | `/attempts/:attemptId/submit` | Empty or `{}` | Persist authoritative result and return completed attempt/review. |
| POST | `/sessions/:sessionId/abandon` | Empty or `{}` | Explicit, idempotent stale-content recovery retaining all history. |

`topicSlug` follows the existing lowercase hyphenated slug convention (maximum120). Optional `targetLevel` must be one of the seven CEFR codes and match the published topic; the server derives its stored level from the topic. It is a target preference, never assessed proficiency. IDs are bounded to30 ASCII letters/digits/underscore/hyphen. Activity type is the exact enum, never free text.

Synthetic request examples (IDs must actually come from the current persisted attempt):

```json
{ "topicSlug": "sample-topic", "targetLevel": "A1" }
```

```json
{
  "answers": [{
    "questionId": "111111111111111111111111",
    "response": "222222222222222222222222",
    "responseNumber": 1,
    "responseTimeMs": 340,
    "audioReplayCount": 1
  }]
}
```

The answer endpoint acknowledges persistence without disclosing evaluation:

```json
{
  "success": true,
  "message": "Responses recorded",
  "data": {
    "attemptId": "attempt-fixture",
    "accepted": [{ "questionId": "111111111111111111111111", "responseNumber": 1 }]
  }
}
```

Answer batches contain1–20 distinct question IDs. `responseNumber` is required, integer1–5, and must equal the next number for that question. Repeated/stale counters return409 without changing history. `response` is a nonempty string: opaque option ID (maximum30) for matching, whole word/phrase (maximum255) for text. DTO transport maximum is500, with the stricter activity bounds enforced by the service. Unknown/nested score, correctness, role, ownership and key fields are rejected by the existing whitelist/forbid pipe. Optional telemetry is an integer, not null: `responseTimeMs`0–3,600,000; `audioReplayCount`0–100 and only allowed for audio activities. Telemetry is untrusted and does not influence score or authorization.

Foreign and nonexistent private resources share404. Other safe statuses:400 invalid DTO/option/target/duplicate batch or one-to-one violation;401 invalid/missing identity;403 staff or untrusted Origin;409 invalid sequence, stale content/response/state, incomplete submission or exhausted transaction conflict;422 published content cannot safely supply the games;503 disabled auth/unavailable persistence. Validation details use the existing safe field/code/message contract and never echo submitted answers.

## Lifecycle, availability and result shapes

`LearningSession` is one topic run, following accepted ADR0001. At most one ACTIVE run per learner/topic uses a nullable unique active key. Session output contains `id`, `status`, snapshot topic `{slug,title,level}`, `startedAt`, `completedAt`, `completedActivities`, `totalScore`, and five ordered `activities`. Each activity exposes type/order/completed/available, an optional `inProgressAttemptId` and attempt summaries (ID, number, status, score/maxScore, correct/question counts). No user ID, content snapshot, answer mapping or draft content is returned.

Order: `AUDIO_TO_WORD` → `WORD_TO_IMAGE` → `AUDIO_TO_IMAGE` → `FILL_IN` → `DICTATION`. All earlier activities need a completed attempt before a later activity starts. Completion means every question received at least one persisted response; no accuracy pass threshold is invented. At most one in-progress attempt exists per run. Starting its type resumes it; another type conflicts. Retrying a completed activity creates a new numbered row, preserving questions/answers and completion state. A completed run may still have a practice retry; an active run may be explicitly abandoned.

Attempt output includes `id`, `sessionId`, type/order/attempt number/status, start/completion timestamps, nullable score/maxScore/correctCount/questionCount/durationMs, `questions` and `review`. Before completion, questions contain only `{id,ordinal,prompt,responses:[{responseNumber,response,submittedAt}]}` and review is empty. After completion, questions are empty and review contains each attempted question's headword/meaning, response history with correctness, `firstTryCorrect` and `finalCorrect`. Abandoned attempts expose neither prompts nor review. Duration uses server timestamps, never client telemetry.

Question generation selects the first up to20 usable, distinct normalized headwords, images and audio URLs in persisted topic order. At least five are required, all from the same published topic/level. Publication validation is reused, plus entry/sense PUBLISHED checks, distinct media and game URL checks. Independent cryptographic shuffles and opaque question/option IDs are persisted with exact prompts and private keys in the start transaction. Resume never regenerates them.

## Activities, normalization and scoring

| Activity | Safe prompt | Response |
|---|---|---|
| AUDIO_TO_WORD | Approved audio URL + shuffled written options | Opaque option ID |
| WORD_TO_IMAGE | Written word + shuffled images with neutral game labels | Opaque option ID |
| AUDIO_TO_IMAGE | Audio URL + shuffled images with neutral labels | Opaque option ID; no written headword/meaning |
| FILL_IN | Image, fully masked letters/digits (spaces/punctuation preserved), `answerMode: WHOLE_WORD` | Complete word/phrase, not missing letters alone |
| DICTATION | Audio URL only | Complete word/phrase |

Matching must remain one-to-one across the latest responses of the entire attempt. Batch swaps are allowed. A selected ID must occur in that persisted attempt's options. Text normalization is only outer trim plus lowercase; internal spaces, punctuation and letters stay meaningful. There is no fuzzy match or invented accepted-alternative field in the current editor/schema.

Each question can record at most five numbered responses, append-only. Score and `correctCount` count correct **first responses**; `maxScore` and `questionCount` equal the number of persisted questions. Review also shows final correctness without treating repeated correction as first-try success. All results are calculated from stored records, in a transaction. Completed submit is idempotent and returns the stored review/timing; further answers conflict. Once all five types complete, the session stores the sum of the **first completed attempt per type** and its completion time. Later retries never inflate or replace this initial run total.

## Answer secrecy and content recovery

Explicit allowlisted projections are used instead of raw Prisma/JSON objects. Hidden keys, sense IDs, storage keys, accepted alternatives, media review metadata and correctness are never returned before submit. Saved responses belong to the current learner and do not include correctness until completion. Recursive unit/HTTP assertions cover serialization for every activity, receipts and errors.

Game URLs must already be approved HTTPS URLs without credentials/query/fragment. Prompt 23 adds only an explicit development loopback HTTP gateway exception for managed assets; test/production and external editorial URLs remain HTTPS-only. External media retain the original basename requirement: 16–64 hexadecimal/hyphen characters plus a supported image/audio extension. Prompt 22 also accepts extensionless managed gateway URLs only when they match the configured API media gateway (HTTPS, or development-only loopback HTTP) plus the exact independent 30-hex asset ID reserved by upload finalization. This branch uses trusted stored IMAGE/AUDIO MIME metadata (PNG/JPEG/WebP or MPEG/WAV/Ogg), APPROVED/reviewer state, verified storage-key shape, SHA-256, scope metadata and positive byte size; a filename or URL alone cannot opt into it. No MIME/signature check or public-delivery authorization is bypassed. The gateway still verifies current storage scope and approved bytes. Arbitrary extensionless external URLs and CUID-shaped manual asset IDs are not accepted. URLs are decoded twice and checked for lexical headword/meaning material. Assets must use a common parent per media kind, distinct filenames and distinct first-eight-character filename prefixes across the selected audio/images, preventing obvious shared-name/directory answer mappings. Ineligible content fails422; the API never fabricates media, renames approved assets, fetches arbitrary remote files or adds a proxy/storage provider. Neutral image labels preserve named game controls; editorial accessibility/media quality still requires human review. These restrictions are intentionally stricter than catalogue publication and require suitable approved assets before real use.

Public vocabulary previews intentionally expose words and media; a learner can study/correlate public material. This is a learning API, not a proctored examination or a signed-media secrecy system. It avoids directly exposing the hidden per-attempt mapping.

The session snapshots all selected headwords/meanings/media server-side. Every unfinished start/read/answer/submit rechecks current publication and selected content. Unpublish, republish or relevant content changes stop unsafe resumption with409 (or422 for invalid current media). Own historical session summaries/completed reviews remain readable. Explicit abandon closes active attempts, releases the active run key and permits a new run once eligible content exists. On a completed run it only cancels an unfinished retry, retaining completed status/total. No partial/fake restored attempt is returned when persisted question shape/order is inconsistent.

## Persistence and verification boundary

**Prompt 10 update:** the historical Prompt 09 blocker described below is resolved on the new isolated `127.0.0.1:3306/vocastep_learning_engine_test` (MariaDB 10.4.32). All five migrations, status and 29 DB tests passed, including seven Learning scenarios and live schema checks. API behavior/ADR are unchanged, `vocastep_dev` remains protected, and Oracle MySQL 8.4 remains unverified. See [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md) and the separate [isolated workflow](./LOCAL_DATABASE.md).

Migration `20261019000000_learning_engine` adds four tables with UTC DATETIME(3), JSON snapshots/prompts/private keys, seven RESTRICT/CASCADE relations, nullable unique active keys, unique retry/order/question/response keys and indexed history queries. The composite question foreign key prevents associating an answer with another attempt. SQL CHECKs fix type-to-order mapping and response numbers1–5. Short Serializable transactions retry P2034/P2002 up to three executions, then return409; no transaction waits during user interaction.

The migration was created/reviewed and matches the current schema offline, preserving all four historical artifacts. Live guard verification confirmed MariaDB10.4.32 and the intended `vocastep_dev`, but found two existing users. Deploy was refused by the unchanged empty-auth-record guard. Status/test also failed their prerequisites; no learning migration/fixtures were applied, and no account was deleted. Historical21 passing DB tests are previous-task evidence, not a result of this task. Four new native-runner DB scenarios are implemented but NOT RUN; concurrency, JSON/constraint enforcement and SQL compatibility still need actual execution on an appropriately safe target. Oracle MySQL8.4 runtime verification is also NOT RUN.

Use the existing documented guard workflow in [LOCAL_DATABASE.md](./LOCAL_DATABASE.md): generate → guarded deploy → status → DB tests. Do not delete the existing users or weaken guards just to run tests. Resolve database ownership/target preparation privately first; no reset, DROP, db push, broad cleanup or default credential is part of this feature. The native suite cleans learning history only for its exact fixture user IDs before cleaning its own content.

## Assignment-linked runs (Prompt 28A)

[ASSIGNMENTS_API.md](./ASSIGNMENTS_API.md) is the canonical create/start contract for
assigned work. Generic self-study create does not accept assignmentId. Assignment
start calls the existing LearningService in the assignment transaction and persists
a nullable assignmentId with a separate learner/assignment active key. All existing
Learning session/attempt routes retain their canonical paths and scoring/sequence
rules. Every linked read/write rechecks current assignment entitlement; revoked or
archived work returns 404, while due-date-expired writes return 409. Authorized
reads of saved results remain available after due date. Assignment activities may
not retry once completed: full-run retries use explicit retry:true and maxRuns on
assignment start. Self-study retries are unchanged. A revoked assignment's history
remains persisted; an old session/attempt URL never grants access.

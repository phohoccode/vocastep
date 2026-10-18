# ADR 0001: Separate topic runs from activity attempts

- Status: accepted
- Date: 2026-10-18

## Decision

`LearningSession` represents one learner's run through one topic. It stores the learner, topic, selected target CEFR level at the start, lifecycle status, and start/completion timestamps. It is not one individual activity attempt.

`LearningActivityAttempt` represents one attempt at exactly one fixed activity type inside a session. It stores the activity type, ordinal sequence, retry/attempt number, lifecycle status, timing and result metrics. `LearningQuestion` belongs to an activity attempt. `AnswerRecord` stores raw submitted response and server evaluation per question/answer attempt.

The service layer enforces the required order `AUDIO_TO_WORD` → `WORD_TO_IMAGE` → `AUDIO_TO_IMAGE` → `FILL_IN` → `DICTATION`. The database stores the ordinal and unique constraints needed to audit order and retries, but does not pretend that relational constraints alone implement the workflow.

## Consequences

- A future result page can show both the complete topic run and each activity attempt without overwriting history.
- Retries remain separate records and can be linked to the same activity ordinal.
- Attempt keys are unique `(sessionId, activityType, attemptNumber)` and `(sessionId, sequenceOrder, attemptNumber)`. Questions use unique `(activityAttemptId, ordinal)`; answers use unique `(questionId, responseNumber)`. Prompt09 names the per-question counter `responseNumber` to distinguish it from activity `attemptNumber`; the learning migration defines the fixed type-to-ordinal mapping without preventing retries.
- The first persistence migration intentionally contains only the account/security foundation required by Prompt 04 plus the shared `CefrLevel` enum. Content, learning, classroom and attendance entities are deferred to their planned prompts so this migration stays reviewable.
- Future migrations must preserve historical records when content is archived or a user is deactivated.

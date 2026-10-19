# ADR 0002 — Assignment lifecycle, entitlement, retries and scores

Status: accepted for Prompt 28A backend implementation, 2026-10-19.

## Context

ADR 0001 defines LearningSession as a five-activity topic run, with numbered activity
attempts and first-response scoring. Classroom membership is live and removal retains
history. No existing Assignment model or canonical assignment endpoint exists.

## Decision

- An assignment belongs to one TEACHER, references one topic and its exact existing
  CefrLevel, and has DRAFT/PUBLISHED/ARCHIVED lifecycle. Only drafts can be edited,
  including target replacement; publication freezes settings/targets. Archive is final
  and never deletes targets, sessions, attempts or answers.
- Targets are owned ACTIVE classrooms and/or specific active STUDENT users. Direct
  targets must be current active members of at least one active classroom owned by
  that teacher when drafted/edited/published, preventing arbitrary student enumeration.
  Duplicate target IDs are rejected and database composite keys prevent duplicates.
- Classroom grants evaluate membership live, not as publication snapshots: removal
  or class archival immediately revokes that grant, including Learning endpoints.
  An explicit direct target is a separate grant and remains valid independently of
  subsequent class removal. A learner with multiple grants appears once. Deactivated
  students/teachers and teachers no longer having TEACHER role cannot participate.
- Drafts are private. Publish validates all targets, future due date (if any), exact
  topic level, current PUBLISHED/nonfuture topic and the existing PublicationService
  quality/media gate atomically. Start reuses LearningService's existing snapshot and
  quality validation; no parallel question/scoring engine exists.
- Add nullable assignmentId to LearningSession; old self-study rows stay NULL. Use
  a separate active key per learner/assignment so assigned runs cannot accidentally
  reuse self-study runs or runs for a different assignment with the same topic.
- maxRuns is 1–5 (default 1), counting all persisted runs including ABANDONED runs.
  Starting with an active run resumes it. After a terminal run, a normal start returns
  the last run; a new run requires explicit `retry:true` and available budget. Retrying
  an active run still resumes it. This makes double-click/retry calls idempotent.
  Assignment activity-level retries after completion are forbidden; full-run retry is
  the only score-changing retry. Self-study activity retries remain unchanged.
- Due dates are optional ISO UTC instants, strictly in the future on create/edit/
  publish. At or after dueAt no new/resumed run or Learning write is accepted (409).
  Authorized reads of existing results remain allowed. Archive revokes learner
  assignment access, including reads/writes through generic Learning routes.
- Completion means all five activities have a first COMPLETED attempt and the run is
  COMPLETED with persisted completedAt and completedActivities=5. Scores are existing
  LearningSession.totalScore and the sum of maxScore from each first completed
  activity attempt; they must agree with persisted attempt totals. Never copy scores
  into Assignment or accept completion/score from a caller.
- Report the best completed run by unrounded percentage (earlier completion/ID breaks
  ties). Expose latest own session ID only to the learner; teacher results expose
  recipient identity/display name, run summaries and aggregate scores, never session/
  attempt/question IDs, raw answers or private keys. Pass threshold is optional 0–100
  integer; completion does not require passing. Missing/inconsistent scores stay null.
- Learner state is COMPLETED if any run completed, otherwise IN_PROGRESS for active
  run, otherwise AVAILABLE. isOverdue is independent and true when dueAt passed and
  no completed run exists. mayStart/mayRetry distinguish expired or exhausted work.
- All target/publish/archive/start writes and their audit events use short Serializable
  transactions, bounded existing contention retries. LearningService runs assigned
  creation in the same transaction and every assigned read/write revalidates current
  entitlement. No client assignmentId is accepted by generic self-study create.
- ADMIN receives 403 for teacher and learner endpoints, consistent with classrooms.

## Consequences

No separate submission/progress score store, target snapshots, notifications or
attendance are needed. History is retained even when entitlement is revoked. Archived
assignment results remain readable by the owner for currently entitled recipients;
removed class-only students are excluded from the live results list. Archived work
cannot be reopened/edited here. Late submissions and re-enrollment/reinstatement
remain separate product decisions. Rollout uses an additive migration, with no shared
development reset or historical migration rewrite.

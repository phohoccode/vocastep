# Database Design

Prompt 03A adds only ContentImportBatch, ContentImportRow and ContentImportAction
through `20261020000000_content_import`. Batch owner/topic FKs and row/action batch
FKs use RESTRICT/CASCADE; unique owner/createKey and batch/operation/key protect
receipts, unique batch/rowNumber protects row identity. JSON holds bounded normalized
candidates, decisions, diagnostics and atomic result mappings; no raw CSV or provider
payload. Existing entry/sense/topic/media models retain their fields and gates.
See [BULK_IMPORT_API.md](./BULK_IMPORT_API.md) for state/retry/retention semantics.

Current delivery: Prompt 06 adds the five content tables described in section 8. Sections 5–7 retain historical migration/gate evidence; their earlier deferred-content statements describe those stages only.

Prompt 07 adds the additive `20261018030000_editorial_review` migration: `VocabularyEntry.status` reuses `ContentStatus`; `MediaAsset.reviewedById`, `reviewedAt` and bounded `rejectionReason` record explicit review, with a named reviewer relation and `(reviewedById,reviewedAt)` index. Existing content rows remain DRAFT/unchanged. Rejected assets use existing `MediaStatus.ARCHIVED`; there is no duplicate review enum. Approval is an admin assertion and does not fetch URLs or verify a licence independently.

This is the logical source of truth for the persistence model. Exact Prisma field types and indexes are introduced through reviewed migrations. The first foundation migration is intentionally limited to account/security records; later prompts add content, learning and classroom entities.

## 1. Core entities

### Users and learning profile

- `User`: `id`, `email`, `passwordHash`, `displayName`, `role`, `status`, timestamps.
- `LearnerProfile`: `userId`, `selectedCefrLevel`, optional study goal and preferences.
- `CefrLevel`: may be a Prisma enum for the seven product options (`PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2`).

The selected level is a learner preference, not a claim that the learner has passed an official level assessment.

### Vocabulary and topics

- `Topic`: title, slug, description, `cefrLevel`, image, publication status and display order.
- `VocabularyEntry`: the written headword and shared metadata, such as IPA or general pronunciation metadata.
- `VocabularySense`: a particular meaning/use of a headword, Vietnamese meaning, part of speech, example and CEFR level.
- `TopicVocabulary`: many-to-many relation between a topic and a specific sense, with display order and optional topic-specific note.
- `MediaAsset`: storage key/URL, media type, locale/accent if audio, alt text, attribution/license metadata and lifecycle status.

A word can have multiple senses and different meanings can be appropriate at different CEFR levels. Therefore do not attach one universal CEFR level to a headword if the meaning changes by level.

### Learning and progress

- `LearningSession`: one learner's run through one topic, including the selected target level at start, status and start/end times.
- `LearningActivityAttempt`: one attempt at exactly one ordered activity type inside a learning session, with retry number, status, timing and result metrics.
- `LearningQuestion`: generated question identity and activity-attempt reference; store enough information to reproduce/audit the question set, without exposing correct answers before submission.
- `AnswerRecord`: question, chosen/typed answer, correctness, attempt count, audio replay count if used, response time and timestamp.
- `LearnerSenseProgress`: learner + sense unique pair, mastery state, last seen, last correct, review due date and aggregate statistics.

Store answer history separately from aggregated progress. This permits reports and changes to the mastery algorithm without losing past attempts.

### Classroom and assignments

- `Classroom`: teacher owner, title, description, status and join-code metadata.
- `ClassroomMember`: classroom + learner relation, join/leave times and membership status.
- `Assignment`: classroom, teacher, topic, required activity scope, assigned date, due date, pass target and settings.
- `AssignmentSubmission`: assignment + learner, state, start/submit time and aggregate result.

The actual activity answer records should remain linked to learning sessions; submission/report views can aggregate those records.

### Attendance

- `AttendanceSession`: an explicitly created classroom meeting with UTC startsAt, title, OPEN/CLOSED status, creator and close timestamp. Prompt 29A implements manual attendance only; no attendance code/QR.
- `AttendanceRecord`: attendance session + learner, explicit status (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), trusted marker, UTC timestamps and optional short note. Missing record is unmarked, never implicitly absent.

Attendance is independent from self-study login/activity. Being logged into the website must not automatically mean the learner attended a class.

### Operations

- `RefreshTokenSession` or equivalent: user, hashed token identifier, expiry, revocation metadata, device/session details kept to a minimum.
- `AuditLog`: sensitive teacher/admin operations, actor, action, target and timestamp; avoid storing secrets or unnecessary student details.

## 2. Relationships (simplified)

```text
User ── LearnerProfile
User ──< ClassroomMember >── Classroom ──< AttendanceSession ──< AttendanceRecord >── User
Classroom ──< Assignment ──< AssignmentSubmission >── User
Topic ──< TopicVocabulary >── VocabularySense ── VocabularyEntry
User ──< LearningSession ──< LearningActivityAttempt ──< LearningQuestion ──< AnswerRecord
User ──< LearnerSenseProgress >── VocabularySense
```

## 3. Constraints and indexes

- Normalize email and enforce uniqueness.
- Unique topic slug.
- Unique `(topicId, vocabularySenseId)` in `TopicVocabulary`.
- Unique `(classroomId, userId)` for a current membership model, or use effective-date fields if rejoining history must be retained.
- Unique `(assignmentId, userId)` in `AssignmentSubmission`.
- Unique `(sessionId, studentId)` in `AttendanceRecord`.
- Index `LearningSession(userId, startedAt)`, `LearningSession(topicId, status)`, `LearningActivityAttempt(sessionId)`, `AnswerRecord(questionId)`, `LearnerSenseProgress(userId, reviewDueAt)`, `Assignment(classroomId, dueAt)` and other frequently used filters after query review.
- Keep the five-activity order in service logic. In the learning migration, use unique `(sessionId, activityType, attemptNumber)` and `(sessionId, sequenceOrder, attemptNumber)`, plus unique `(activityAttemptId, ordinal)` on questions and `(questionId, attemptNumber)` on answer records. Retain a fixed mapping between activity type and sequence order. These constraints support audits/retries but do not enforce completion order.
- Use transactions when a single action must create multiple mutually dependent rows.
- Define deletion behaviour intentionally. Prefer inactive/archive states for content referenced by historical learning results.

## 4. Migration policy

- Use Prisma migrations for schema changes.
- Develop migrations locally, inspect generated SQL and test with a clean database.
- Commit migrations alongside schema changes.
- On production, apply committed migrations with the deployment workflow (`prisma migrate deploy`), not `prisma db push`.
- Never edit an already-applied production migration in place; create a forward corrective migration.
- Back up production data before high-risk schema changes.

The run-versus-activity decision is recorded in [`docs/decisions/0001-learning-session-lifecycle.md`](./decisions/0001-learning-session-lifecycle.md).

## 5. Implemented foundation (Prompt 03)

The initial `apps/api/prisma/schema.prisma` and `20261018000000_auth_foundation/migration.sql` implement `User`, `LearnerProfile`, `RefreshTokenSession`, and `AuditLog`. This follows the implementation plan's rule to add only entities needed by the next feature (authentication). The seven `CefrLevel` values are a MySQL/Prisma enum on the optional profile preference, not a seeded content table or assessed proficiency record. There are no seed accounts, default passwords, CEFR content rows or production samples.

The planned `Topic`, `VocabularyEntry`, `VocabularySense`, `TopicVocabulary`, `MediaAsset`, `LearningSession`, `LearningActivityAttempt`, `LearningQuestion`, `AnswerRecord`, `LearnerSenseProgress`, classroom/assignment/session/attendance models are deferred to Prompts 05–11. Their unique topic slugs, topic-to-sense keys, session/attempt keys, membership/submission/attendance keys and report indexes must accompany those migrations; they are not claimed to exist in this initial artifact.

Prisma CLI, client and the official MariaDB/MySQL adapter are pinned together to stable **7.10.1**, whose engines support the pinned Node 22.13.1. `prisma.config.ts` defines the datasource URL; schema uses the modern `prisma-client` generator with an ignored local output directory, CommonJS module format and extensionless imports compatible with the existing Nest/Jest setup. No existing framework major was changed.

Use MySQL **8.0.16+** (8.4 LTS preferred) for enforced expression CHECK constraints. IDs use bounded CUID strings; email is unique `VARCHAR(254)` and must be trimmed/lowercased before persistence. A reviewed SQL CHECK also requires byte-exact equality with `LOWER(TRIM(email))`, since Prisma cannot express that check. Preserve it in later migrations. `tokenHash` is a unique fixed-length SHA-256 digest/identifier, never a raw token. Sensitive fields must remain server-side and be explicitly selected out of future response DTOs.

All timestamps use `DATETIME(3)` and the lazy runtime adapter sets session timezone `Z` (UTC). `@updatedAt` is maintained by Prisma, not a SQL update trigger; SQL tools/inserts must supply `updatedAt`. All three initial foreign keys use `ON DELETE RESTRICT` to retain audit/security history when an account is deactivated. Retention/deletion requires an explicit future workflow, not an accidental cascade.

The migration was generated **offline from empty to schema**, with the normalized-email CHECK appended and reviewed. `pnpm prisma:check-migration` repeats that offline diff and compares the complete generated SQL plus the CHECK to the stored artifact and MySQL provider lock. It needs no live DB. An empty SQL result is treated as failure even if a CLI exits with code 0.

There is no local database configured in the task environment, so this migration has **not been applied** and DB-backed execution/integration tests have **not run**. Schema validation, generation and SQL comparison are not proof of database compatibility at execution time. Before implementing dependent features, verify a dedicated local MySQL target, apply/reapply on a disposable clean database, test uniqueness/CHECK/foreign keys and prove UTC round-trips. Never test against a guessed remote target.

No seed script is needed for enums. Any later CEFR metadata/content seed must use stable keys and idempotent upserts, contain only non-sensitive licensed examples, and never create a known admin password. Do not add a seed script that secretly relies on a remote or production URL.


## 6. Local execution gate (Prompt 04)

[LOCAL_DATABASE.md](./LOCAL_DATABASE.md) now defines a dedicated MySQL 8.4.7 Compose target, explicit safe-target guard, deploy/status commands and opt-in DB integration tests. The initial schema, migration SQL and foreign-key/CHECK policies remain unchanged; no migration-history rewrite was needed. Offline diff still verifies the complete SQL artifact including the Prisma-unrepresentable CHECK.

Actual migration execution is still **BLOCKED**: installed Docker CLI/Compose cannot reach the stopped Engine, and the existing XAMPP `mysqld` listener found on port 3306 is not an established safe disposable target. No explicit test URL is configured. Catalog/constraint/UTC/persistence assertions are implemented but **not executed on MySQL**. This gate must be resolved before Prompt 05 authentication; no production compatibility claim follows from offline checks.

## 7. Authentication persistence and executed local gate (Prompt 05)

This supersedes the Prompt 04 blocker above for the now-authorized XAMPP target only. The existing URL already selected loopback:3306 / `vocastep_dev`; no env edit or credential guessing was needed. Metadata proved the database empty before migration deployment. Server product/version is **MariaDB 10.4.32**. Initial migration and new `20261018010000_refresh_rotation_family` were deployed with Prisma Migrate, and status/persistence/auth tests passed. Oracle MySQL 8.4 remains NOT RUN, not implicitly covered by MariaDB.

The forward migration adds `RefreshTokenSession.familyId` as a bounded rotation identifier and `(familyId, revokedAt)` index, with a nullable-add/backfill/non-null sequence that preserves existing token history. It does not rewrite the initial migration or weaken CHECK/FK/unique constraints. The offline checker verifies the original SQL plus exactly the reviewed family delta against the current schema. No unrelated entities/seeds were added.

Registration creates User + LearnerProfile atomically, with Argon2id hashes and explicit STUDENT role. Refresh rotation uses a conditional unrevoked/unexpired update in a short transaction; replay, expiry or inactive user commits family revocation before returning a safe 401. DB tests prove a concurrent refresh creates at most one successor and replay revokes all surviving sessions. Cleanup deletes only sessions/profile/user associated with each test's unique example.test identifier. See [AUTH_API.md](./AUTH_API.md) and [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) for contracts, commands and compatibility evidence.

## 8. Content foundation (Prompt 06)

`20261018020000_content_foundation` adds `Topic`, `VocabularyEntry`, `VocabularySense`, `TopicVocabulary` and `MediaAsset`; neither applied authentication migration was rewritten. The offline migration checker compares the three reviewed artifacts with the current schema, preserving the normalized-email CHECK. The new migration was applied with the guarded deploy command to loopback:3306 / `vocastep_dev` on MariaDB 10.4.32. Oracle MySQL 8.4 execution remains NOT RUN.

- Topic has a unique lowercase public slug, title/description, target `CefrLevel`, display order, `TopicStatus` (DRAFT/PUBLISHED/ARCHIVED), optional publication timestamp and cover relation. Public reads require PUBLISHED and a nonfuture publication timestamp. Indexes cover `(cefrLevel,status,displayOrder)` and `(status,title,id)`.
- Entry preserves displayed spelling separately from unique `normalizedHeadword`, with optional IPA and pronunciation relation. The starter canonical lookup uses `light`; future authoring must normalize lookup keys consistently (trim, NFC, lowercase) without altering displayed spelling. The current database collation is `utf8mb4_unicode_ci`; lookup uniqueness follows its case/accent equivalence. Distinct spelling/lexical-identity requirements need an explicit future collation decision.
- Sense owns Vietnamese meaning, optional English definition/part of speech/examples/translation, its own CEFR level, ContentStatus and optional image. An entry can have multiple senses at different levels. `(entryId,cefrLevel,meaningVi)` is unique; level/status and entry/status indexes support previews.
- TopicVocabulary references the exact sense, with composite primary key `(topicId,vocabularySenseId)`, unique `(topicId,displayOrder)`, optional note and reverse sense/order index. MVP associations require topic/sense level equality through server policy `requireMatchingLevel`; seed calls that policy. Public queries also exclude mismatched or nonpublished senses. There is no database cross-table level CHECK; later write services must reuse the rule when linking or editing levels.
- Media stores metadata only: IMAGE/AUDIO, DRAFT/APPROVED/ARCHIVED, optional public URL/storage key, provider scope, byte size, SHA-256, MIME/alt text/locale/accent/source/attribution/license and timestamps. Named TopicCover, SenseImage and EntryPronunciation relations avoid ambiguity. `MediaUploadIntent` is an additive owner/expiry/idempotency table; it stores no bytes and has exact pending/verified keys. Public projection permits only matching approved kinds with HTTPS gateway URLs without credentials, query strings or fragments; images require meaningful alt text. Missing/unapproved assets are consistently null and storage keys are never selected publicly. The `20261019010000_media_storage` migration is additive and does not rewrite the five earlier artifacts.
- Six content foreign keys deliberately use RESTRICT for topic/sense/entry dependencies and SET NULL for optional media references; updates cascade. All timestamps retain UTC DATETIME(3)/Prisma updatedAt conventions. Future learning/history references still require their own restricted relations and archival policy.

`pnpm db:seed:xampp` creates two illustrative A1/B1 DRAFT topics linked to two meanings of one headword, with no media, users or credentials. These assignments are development examples, not an authoritative CEFR syllabus. Existing topic slugs are skipped entirely; natural-key entry/sense upserts have empty updates. Repeated seed preserves editor changes and associations rather than republishing/rebuilding them. See [LOCAL_DATABASE.md](./LOCAL_DATABASE.md) for the explicit local guard and verification workflow.

Admin content writes use the existing `AuditLog` relation, exact restricted foreign keys and Serializable transactions. The publication gate requires five distinct same-level senses, nonarchived entry/sense records, approved HTTPS image/audio with meaningful alt/source/attribution/license metadata, and valid audio locale/accent. Published dependencies cannot be edited/revoked until every affected topic is explicitly unpublished. No content hard-delete endpoint is exposed.


## Prompt 09 learning persistence

New forward artifact: `20261019000000_learning_engine`. Existing four migration files are unchanged. It adds LearningSession (topic run, level/content snapshot, active/completed/abandoned status/times/initial total), LearningActivityAttempt (fixed type/order, numbered retry, status and score metrics), LearningQuestion (opaque ID, ordered prompt/private key JSON, restricted sense reference), and AnswerRecord (append-only raw/normalized response, server correctness, bounded telemetry and timestamp).

Unique nullable active keys prevent duplicate active learner/topic runs and multiple in-progress attempts within a run. Retry keys follow ADR0001. The per-question counter is now named `responseNumber`, unique with question ID; this supersedes the earlier logical `AnswerRecord.attemptNumber` name. A composite question/attempt FK prevents answers crossing attempts. Seven new FKs deliberately RESTRICT deletion and cascade identifier updates. Unique/indexed history paths and SQL CHECKs enforce type/order and response range1?5. UTC DATETIME(3), Prisma-managed updatedAt and the existing mysql provider/Prisma7.10.1 conventions remain.

JSON columns contain versioned selected-content snapshots and exact persisted shuffled prompts/private answer keys, always projected through explicit allowlists. All operation writes use short Serializable transactions with at most three executions on P2034/P2002. Completion metrics derive from saved first responses/first completed attempts; see LEARNING_API.md for the full rules.

Offline SQL consistency and schema/client generation pass. Read-only target verification confirmed MariaDB10.4.32 and vocastep_dev, with four complete historical migrations and two users. The unchanged guard refused deploy, so the new SQL has NOT been applied/tested on MariaDB; the four new DB scenarios remain NOT RUN. No existing account/content is removed, and Oracle MySQL8.4 runtime compatibility remains unverified.

## Prompt 10 isolated verification

The Prompt 09 execution boundary above is now resolved on the separate `127.0.0.1:3306/vocastep_learning_engine_test`, XAMPP MariaDB 10.4.32. All five immutable migrations deployed; repeat deploy and status passed with complete checksum-matching history. The native suite passed 29/29 tests, including seven Learning scenarios and live metadata/constraint inspection. MariaDB stores JSON as LONGTEXT plus JSON_VALID checks; all 11 Learning datetime columns have precision 3. No schema/SQL or lifecycle decision changed. `vocastep_dev` remains untouched; Oracle MySQL 8.4 remains unverified. See [LEARNING_DATABASE_VERIFICATION.md](./LEARNING_DATABASE_VERIFICATION.md).

## Classroom foundation (Prompt 26A)

`20261019020000_classroom_foundation` is a new forward migration; six historical
artifacts remain unchanged. Classroom references the existing teacher User and
optional CefrLevel; ClassroomMembership references the existing student User and
class. All three foreign keys use RESTRICT/CASCADE to retain history. Composite
unique `(classroomId,studentId)` prevents duplicate memberships, including under
concurrent joins. Removed memberships remain stored; classes archive without
deleting memberships or Learning history. Secure join codes store a unique
nullable SHA-256 hash only, with enabled/expiry/rotation timestamps; no plaintext.
Indexes cover owner/status/time and membership/student/status/time. All new
timestamps use UTC DATETIME(3), with Prisma updatedAt handling.

Seven migrations deployed and status/checksums passed on the newly created
`vocastep_learning_engine_test_26a0c1a55e91` (MariaDB 10.4.32). Native DB suite
passed 32/32, including actual Classroom HTTP/auth/Prisma tenant/code/concurrency
and audit rollback tests. Post-run guard verified all 16 application tables empty.
No shared `vocastep_dev` migration or writes occurred; Oracle MySQL 8.4 remains
NOT RUN. See [CLASSROOM_API.md](./CLASSROOM_API.md) for lifecycle and projection.

## Assignments foundation (Prompt 28A)

Forward migration `20261019030000_assignments` adds Assignment,
AssignmentClassroomTarget and AssignmentStudentTarget, plus nullable
LearningSession.assignmentId and `(assignmentId,userId,startedAt,id)` index. Seven
new foreign keys use RESTRICT/CASCADE; target composite primary keys prevent
duplicates. Existing sessions stay NULL/self-study; no historical score is copied
or rewritten. Existing User/CefrLevel, UTC DATETIME(3), MySQL provider and Prisma
version are reused. All seven historical SQL artifacts are unchanged. Targets can
only be replaced while DRAFT, before any assigned Learning session is permitted.

Assignment progress derives from authoritative Learning run/attempt metrics, with
no separate submission/score table. Completion, live class/direct entitlement,
full-run retry limits and due dates are defined in
[ADR 0002](./decisions/0002-assignment-lifecycle-retries-and-results.md) and
[ASSIGNMENTS_API.md](./ASSIGNMENTS_API.md). Archive/removal never deletes history.

All eight migrations were deployed only on new isolated MariaDB 10.4.32 database
`vocastep_learning_engine_test_28a4ba7d51c0`. DB suite final PASS 35/35; post-run
status/checksum/emptiness gate PASS for all 19 application tables. Shared
vocastep_dev was not migrated or mutated. Oracle MySQL 8.4 remains NOT RUN.


## Manual classroom attendance (Prompt 29A)

Current implementation uses AttendanceSession for the previously conceptual
ClassSession, keeping attendance separate from LearningSession and assignments.
See [ATTENDANCE_API.md](./ATTENDANCE_API.md) for the exact Gemini contract and
[ADR 0003](./decisions/0003-manual-classroom-attendance.md) for lifecycle/roster rules.

Forward migration `20261019040000_attendance` adds two tables, OPEN/CLOSED and
PRESENT/ABSENT/LATE/EXCUSED enums, unique `(classroomId,startsAt)`, composite primary
key `(sessionId,studentId)`, class/status/time and student/history indexes, and five
RESTRICT/CASCADE foreign keys to Classroom/User/session. All UTC timestamps use
DATETIME(3); createdAt/updatedAt follow existing Prisma conventions. No old migration,
Learning schema, assignment schema, production seed or environment setting changes.

Only the authenticated TEACHER owner manages sessions and current eligible members.
Roster/summary are live current membership views, including after close; records for
removed members persist and remain in their own student history. No record means
unmarked. Closing sets CLOSED/closedAt, inserts no marks and prevents ordinary edits.
Create/mark/close share Serializable transactions with their AuditLog writes.

All nine migrations were applied only to isolated MariaDB 10.4.32 database
`vocastep_learning_engine_test_29a0b8e74c12`. Native suite PASS 38/38 including three
attendance scenarios; postflight verified fixture cleanup/checksum history. The
shared vocastep_dev was not migrated or mutated. Oracle MySQL 8.4 remains NOT RUN.

## Stage5 media enrichment

Migration `20261022000000_media_enrichment` adds nullable
`MediaAsset.enrichmentProvenance` and `MediaEnrichmentOperation` for owner-scoped
request/input identity, conservative daily character reservations and durable
finalize recovery. Existing assets remain unchanged; no domain content is seeded.
See [Stage5 contract](./STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md) and
[backend evidence](./STAGE5_CODEX_BACKEND_IMPLEMENTATION_REPORT.md).
Disable the feature to roll back application usage; retain additive columns/table
and their audit/provenance records. Never reset/drop data to downgrade.

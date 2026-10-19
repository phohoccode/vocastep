# ADR 0003 - Manual classroom attendance

Date: 2026-10-19. Status: accepted for Prompt 29A.

The existing schema has Classroom and ClassroomMembership, but no meeting entity.
DATABASE.md's conceptual ClassSession is implemented as AttendanceSession to make
its distinction from LearningSession explicit. No QR/code or automatic presence.

- Only the authenticated TEACHER owner manages attendance. Reuse TeacherGuard,
  ClassroomUnitOfWork.owned, bearer authentication and trusted-Origin protection.
  ADMIN has no implicit ownership bypass; STUDENT only reads their own history.
- AttendanceSession is an explicitly created meeting: title, startsAt UTC, OPEN or
  CLOSED, creator, timestamps. Past/future meeting times are allowed; timestamp
  precision is milliseconds. Unique (classroomId, startsAt) prevents double creation.
  Repeating the same normalized title/time returns the existing session without
  another audit; a different title at the same time returns 409. No global
  idempotency system is introduced. The creation response is always 201.
- Creating/marking requires an ACTIVE owned class. The owner may read or close an
  existing session in an archived class. Close is idempotent and final, adds no
  records and never changes unmarked students to ABSENT. No correction/reopen/delete
  flow is included. Concurrent close/mark serialize within existing transactions.
- The paginated teacher roster and its summary use current ACTIVE memberships with
  ACTIVE STUDENT identities, including after close. Roster is explicitly live, not
  a historical enrollment snapshot: later enrollment/removal may change its counts.
  Removed/inactive members cannot be marked. Their existing records are retained;
  student-owned history still returns their own records, even after removal or
  class archival. No unmarked historical row is manufactured.
- No record means record:null in the roster (unmarked). Only PRESENT/ABSENT/LATE/EXCUSED can be
  explicitly written. One record per session/student has a composite primary key.
  A status is required on each mark; omitted note preserves it, null clears it.
  Note is bounded to 500 trimmed characters and is visible to that student as well
  as the owning teacher; it must not contain private third-party information.
- Student history is paginated recorded marks only, not an inferred list of absences
  or all meetings. It includes their note/status and safe meeting/class labels, not
  other students, teacher identity, roster, email or account information.
- Each actual create, mark/update or close and its actor/action/target-only AuditLog
  write share a short Serializable transaction with existing bounded contention
  retries. Notes, roster and request bodies never enter audit metadata.
- Use /classrooms/:classroomId/attendance-sessions, /attendance-sessions and
  /student/attendance under the existing /api/v1 prefix. Detail paginates the roster
  and returns counts for the entire current roster, not just the page. Teacher
  overview is a paginated owned-session list; no advanced reports or duplicate
  summary subsystem is added.

All foreign keys preserve history with RESTRICT/CASCADE. No relation to assignments,
self-study, questions, scores or activity attempts is introduced. Apply the additive
migration only to a positively verified isolated test target in this task.

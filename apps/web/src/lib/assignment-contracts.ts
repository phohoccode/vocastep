import { record, type Guard } from './contracts';
import { CEFR_CODES } from './types';
import type {
  AssignmentProgressDto,
  AssignmentProgressState,
  AssignmentStatus,
  CefrCode,
  LearnerAssignmentView,
  TeacherAssignmentResultItem,
  TeacherAssignmentView,
} from './types';

const text = (v: unknown): v is string => typeof v === 'string';
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const dateStringOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const dateString = (v: unknown): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v));

export const isAssignmentStatus = (v: unknown): v is AssignmentStatus =>
  v === 'DRAFT' || v === 'PUBLISHED' || v === 'ARCHIVED';

export const isAssignmentProgressState = (
  v: unknown,
): v is AssignmentProgressState =>
  v === 'AVAILABLE' || v === 'IN_PROGRESS' || v === 'COMPLETED';

export const isCefrCode = (v: unknown): v is CefrCode =>
  typeof v === 'string' && CEFR_CODES.includes(v as CefrCode);

export const isAssignmentProgressDto: Guard<AssignmentProgressDto> = (
  v,
): v is AssignmentProgressDto =>
  record(v) &&
  isAssignmentProgressState(v.state) &&
  typeof v.isOverdue === 'boolean' &&
  integer(v.runsStarted) &&
  integer(v.completedRuns) &&
  typeof v.mayStart === 'boolean' &&
  typeof v.mayRetry === 'boolean' &&
  (v.bestScore === null || typeof v.bestScore === 'number') &&
  (v.maxScore === null || typeof v.maxScore === 'number') &&
  (v.percent === null ||
    (typeof v.percent === 'number' && v.percent >= 0 && v.percent <= 100)) &&
  (v.passed === null || typeof v.passed === 'boolean') &&
  dateStringOrNull(v.completedAt);

export const isTeacherAssignmentView: Guard<TeacherAssignmentView> = (
  v,
): v is TeacherAssignmentView =>
  record(v) &&
  text(v.id) &&
  text(v.teacherId) &&
  text(v.topicId) &&
  text(v.title) &&
  (v.instructions === null || text(v.instructions)) &&
  isCefrCode(v.targetCefrLevel) &&
  dateStringOrNull(v.dueAt) &&
  integer(v.maxRuns) &&
  v.maxRuns >= 1 &&
  v.maxRuns <= 5 &&
  (v.passPercent === null || integer(v.passPercent)) &&
  isAssignmentStatus(v.status) &&
  dateStringOrNull(v.publishedAt) &&
  dateStringOrNull(v.archivedAt) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt) &&
  record(v.topic) &&
  text(v.topic.id) &&
  text(v.topic.slug) &&
  text(v.topic.title) &&
  isCefrCode(v.topic.cefrLevel) &&
  Array.isArray(v.classroomTargets) &&
  v.classroomTargets.every(
    (ct) =>
      record(ct) &&
      text(ct.classroomId) &&
      record(ct.classroom) &&
      text(ct.classroom.id) &&
      text(ct.classroom.name) &&
      (ct.classroom.status === 'ACTIVE' || ct.classroom.status === 'ARCHIVED'),
  ) &&
  Array.isArray(v.studentTargets) &&
  v.studentTargets.every(
    (st) =>
      record(st) &&
      text(st.studentId) &&
      record(st.student) &&
      text(st.student.id) &&
      text(st.student.displayName),
  );

export const isTeacherAssignmentResultItem: Guard<TeacherAssignmentResultItem> =
  (v): v is TeacherAssignmentResultItem =>
    record(v) &&
    record(v.student) &&
    text(v.student.id) &&
    text(v.student.displayName) &&
    isAssignmentProgressDto(v.progress);

export const isLearnerAssignmentView: Guard<LearnerAssignmentView> = (
  v,
): v is LearnerAssignmentView =>
  record(v) &&
  text(v.id) &&
  text(v.title) &&
  (v.instructions === null || text(v.instructions)) &&
  record(v.topic) &&
  text(v.topic.id) &&
  text(v.topic.slug) &&
  text(v.topic.title) &&
  isCefrCode(v.topic.cefrLevel) &&
  isCefrCode(v.targetCefrLevel) &&
  dateStringOrNull(v.dueAt) &&
  integer(v.maxRuns) &&
  (v.passPercent === null || integer(v.passPercent)) &&
  dateString(v.publishedAt) &&
  isAssignmentProgressDto(v.progress) &&
  (v.latestSessionId === null || text(v.latestSessionId));

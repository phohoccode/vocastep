import { record, type Guard } from './contracts';
import {
  CEFR_CODES,
  LEARNING_ACTIVITY_ORDER,
  type ReportAssignmentIdentity,
  type ReportAssignmentItem,
  type ReportAssignmentMetrics,
  type ReportAttendanceItem,
  type ReportAttendanceMetrics,
  type ReportAttendanceSummary,
  type ReportLearningItem,
  type ReportLearningMetrics,
  type ReportMeetingIdentity,
  type ReportPeriodView,
  type ReportStudentIdentity,
  type ReportStudentItem,
  type ReportSummaryView,
  type ReportTopicIdentity,
  type ReportUnavailable,
} from './types';

const text = (v: unknown): v is string => typeof v === 'string';
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const numberOrNull = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isFinite(v));
const dateString = (v: unknown): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v));
const dateStringOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));

export const isReportPeriodView: Guard<ReportPeriodView> = (
  v,
): v is ReportPeriodView =>
  record(v) &&
  dateString(v.from) &&
  dateString(v.toExclusive) &&
  dateString(v.asOf) &&
  v.timezone === 'UTC';

export const isReportAssignmentMetrics: Guard<ReportAssignmentMetrics> = (
  v,
): v is ReportAssignmentMetrics =>
  record(v) &&
  v.availability === 'AVAILABLE' &&
  integer(v.recipients) &&
  integer(v.completed) &&
  integer(v.overdue) &&
  integer(v.scoredRecipients) &&
  numberOrNull(v.completionPercent) &&
  numberOrNull(v.averageBestPercent);

export const isReportAttendanceMetrics: Guard<ReportAttendanceMetrics> = (
  v,
): v is ReportAttendanceMetrics =>
  record(v) &&
  v.availability === 'AVAILABLE' &&
  integer(v.opportunities) &&
  integer(v.present) &&
  integer(v.late) &&
  integer(v.absent) &&
  integer(v.excused) &&
  integer(v.unmarked) &&
  numberOrNull(v.attendancePercent);

export const isReportAttendanceSummary: Guard<ReportAttendanceSummary> = (
  v,
): v is ReportAttendanceSummary =>
  record(v) && integer(v.sessions) && isReportAttendanceMetrics(v);

export const isReportLearningMetrics: Guard<ReportLearningMetrics> = (
  v,
): v is ReportLearningMetrics =>
  record(v) &&
  v.availability === 'AVAILABLE' &&
  integer(v.startedRuns) &&
  integer(v.completedRuns) &&
  integer(v.scoredRuns) &&
  numberOrNull(v.totalScore) &&
  numberOrNull(v.maxScore) &&
  numberOrNull(v.accuracyPercent);

export const isReportUnavailable: Guard<ReportUnavailable> = (
  v,
): v is ReportUnavailable =>
  record(v) &&
  v.availability === 'UNAVAILABLE' &&
  v.reason === 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE';

export const isReportSummaryView: Guard<ReportSummaryView> = (
  v,
): v is ReportSummaryView =>
  record(v) &&
  isReportPeriodView(v.period) &&
  integer(v.classroomCount) &&
  integer(v.learnerCount) &&
  isReportAssignmentMetrics(v.assignments) &&
  isReportAttendanceSummary(v.attendance) &&
  isReportLearningMetrics(v.learning) &&
  isReportUnavailable(v.selfStudy);

export const isReportStudentIdentity: Guard<ReportStudentIdentity> = (
  v,
): v is ReportStudentIdentity =>
  record(v) && text(v.id) && text(v.displayName);

export const isReportStudentItem: Guard<ReportStudentItem> = (
  v,
): v is ReportStudentItem =>
  record(v) &&
  isReportStudentIdentity(v.student) &&
  isReportPeriodView(v.period) &&
  isReportAssignmentMetrics(v.assignments) &&
  isReportAttendanceMetrics(v.attendance) &&
  isReportLearningMetrics(v.learning);

export const isReportAssignmentIdentity: Guard<ReportAssignmentIdentity> = (
  v,
): v is ReportAssignmentIdentity =>
  record(v) &&
  text(v.id) &&
  text(v.title) &&
  (v.status === 'PUBLISHED' || v.status === 'ARCHIVED') &&
  dateStringOrNull(v.dueAt) &&
  dateString(v.publishedAt);

export const isReportAssignmentItem: Guard<ReportAssignmentItem> = (
  v,
): v is ReportAssignmentItem =>
  record(v) &&
  record(v.assignment) &&
  isReportAssignmentIdentity(v.assignment) &&
  record(v.period) &&
  isReportPeriodView(v.period) &&
  isReportAssignmentMetrics(v);

export const isReportMeetingIdentity: Guard<ReportMeetingIdentity> = (
  v,
): v is ReportMeetingIdentity =>
  record(v) &&
  text(v.id) &&
  text(v.title) &&
  (v.status === 'OPEN' || v.status === 'CLOSED') &&
  dateString(v.startsAt);

export const isReportAttendanceItem: Guard<ReportAttendanceItem> = (
  v,
): v is ReportAttendanceItem =>
  record(v) &&
  record(v.session) &&
  isReportMeetingIdentity(v.session) &&
  record(v.period) &&
  isReportPeriodView(v.period) &&
  isReportAttendanceMetrics(v);

export const isReportTopicIdentity: Guard<ReportTopicIdentity> = (
  v,
): v is ReportTopicIdentity => record(v) && text(v.id) && text(v.title);

export const isReportLearningItem: Guard<ReportLearningItem> = (
  v,
): v is ReportLearningItem =>
  record(v) &&
  isReportTopicIdentity(v.topic) &&
  typeof v.level === 'string' &&
  (CEFR_CODES as readonly string[]).includes(v.level) &&
  typeof v.activityType === 'string' &&
  (LEARNING_ACTIVITY_ORDER as readonly string[]).includes(v.activityType) &&
  isReportPeriodView(v.period) &&
  integer(v.completedAttempts) &&
  integer(v.scoredAttempts) &&
  numberOrNull(v.totalScore) &&
  numberOrNull(v.maxScore) &&
  numberOrNull(v.accuracyPercent);

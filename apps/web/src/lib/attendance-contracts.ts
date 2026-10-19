import { isMeta, record, type Guard } from './contracts';
import type {
  AttendanceClassInfo,
  AttendanceDetailView,
  AttendanceRecord,
  AttendanceRosterItem,
  AttendanceSession,
  AttendanceSessionListItem,
  AttendanceSessionStatus,
  AttendanceStatus,
  AttendanceStudentInfo,
  AttendanceSummary,
  StudentAttendanceHistoryItem,
} from './types';

const text = (v: unknown): v is string => typeof v === 'string';
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const dateStringOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const dateString = (v: unknown): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v));

export const isAttendanceSessionStatus = (
  v: unknown,
): v is AttendanceSessionStatus => v === 'OPEN' || v === 'CLOSED';

export const isAttendanceStatus = (v: unknown): v is AttendanceStatus =>
  v === 'PRESENT' || v === 'ABSENT' || v === 'LATE' || v === 'EXCUSED';

export const isAttendanceClassInfo: Guard<AttendanceClassInfo> = (
  v,
): v is AttendanceClassInfo => record(v) && text(v.id) && text(v.name);

export const isAttendanceSession: Guard<AttendanceSession> = (
  v,
): v is AttendanceSession =>
  record(v) &&
  text(v.id) &&
  text(v.classroomId) &&
  text(v.createdById) &&
  text(v.title) &&
  dateString(v.startsAt) &&
  isAttendanceSessionStatus(v.status) &&
  dateStringOrNull(v.closedAt) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt);

export const isAttendanceSessionListItem: Guard<AttendanceSessionListItem> = (
  v,
): v is AttendanceSessionListItem =>
  record(v) &&
  record(v.classroom) &&
  isAttendanceClassInfo(v.classroom) &&
  isAttendanceSession(v);

export const isAttendanceRecord: Guard<AttendanceRecord> = (
  v,
): v is AttendanceRecord =>
  record(v) &&
  text(v.sessionId) &&
  text(v.studentId) &&
  isAttendanceStatus(v.status) &&
  (v.note === null || text(v.note)) &&
  text(v.markedById) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt);

export const isAttendanceStudentInfo: Guard<AttendanceStudentInfo> = (
  v,
): v is AttendanceStudentInfo =>
  record(v) && text(v.id) && text(v.displayName);

export const isAttendanceRosterItem: Guard<AttendanceRosterItem> = (
  v,
): v is AttendanceRosterItem =>
  record(v) &&
  record(v.student) &&
  isAttendanceStudentInfo(v.student) &&
  (v.record === null || isAttendanceRecord(v.record));

export const isAttendanceSummary: Guard<AttendanceSummary> = (
  v,
): v is AttendanceSummary =>
  record(v) &&
  integer(v.total) &&
  integer(v.unmarked) &&
  integer(v.present) &&
  integer(v.absent) &&
  integer(v.late) &&
  integer(v.excused);

export const isAttendanceDetailView: Guard<AttendanceDetailView> = (
  v,
): v is AttendanceDetailView =>
  record(v) &&
  isAttendanceSession(v.session) &&
  isAttendanceSummary(v.summary) &&
  record(v.roster) &&
  Array.isArray(v.roster.items) &&
  v.roster.items.every(isAttendanceRosterItem) &&
  isMeta(v.roster.meta);

export const isStudentAttendanceHistoryItem: Guard<
  StudentAttendanceHistoryItem
> = (v): v is StudentAttendanceHistoryItem =>
  record(v) &&
  isAttendanceStatus(v.status) &&
  (v.note === null || text(v.note)) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt) &&
  record(v.session) &&
  text(v.session.id) &&
  text(v.session.title) &&
  dateString(v.session.startsAt) &&
  isAttendanceSessionStatus(v.session.status) &&
  dateStringOrNull(v.session.closedAt) &&
  isAttendanceClassInfo(v.session.classroom);

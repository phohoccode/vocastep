import { record, type Guard } from './contracts';
import { CEFR_CODES } from './types';
import type {
  CefrCode,
  ClassroomMembership,
  ClassroomRosterMember,
  ClassroomStatus,
  ClassroomTeacherView,
  JoinCodeRotateResponse,
  MembershipStatus,
  StudentClassroomMembership,
  StudentClassroomView,
} from './types';

const text = (v: unknown): v is string => typeof v === 'string';
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const dateStringOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const dateString = (v: unknown): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v));

export const isClassroomStatus = (v: unknown): v is ClassroomStatus =>
  v === 'ACTIVE' || v === 'ARCHIVED';

export const isMembershipStatus = (v: unknown): v is MembershipStatus =>
  v === 'ACTIVE' || v === 'REMOVED';

export const isCefrCodeOrNull = (v: unknown): v is CefrCode | null =>
  v === null || (typeof v === 'string' && CEFR_CODES.includes(v as CefrCode));

export const isClassroomTeacherView: Guard<ClassroomTeacherView> = (
  v,
): v is ClassroomTeacherView =>
  record(v) &&
  text(v.id) &&
  text(v.teacherId) &&
  text(v.name) &&
  (v.description === null || text(v.description)) &&
  isCefrCodeOrNull(v.targetCefrLevel) &&
  isClassroomStatus(v.status) &&
  dateStringOrNull(v.archivedAt) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt) &&
  typeof v.joinCodeEnabled === 'boolean' &&
  dateStringOrNull(v.joinCodeExpiresAt) &&
  dateStringOrNull(v.joinCodeRotatedAt) &&
  record(v._count) &&
  integer(v._count.memberships);

export const isClassroomMembership: Guard<ClassroomMembership> = (
  v,
): v is ClassroomMembership =>
  record(v) &&
  text(v.id) &&
  text(v.classroomId) &&
  text(v.studentId) &&
  isMembershipStatus(v.status) &&
  dateString(v.joinedAt) &&
  dateStringOrNull(v.removedAt);

export const isClassroomRosterMember: Guard<ClassroomRosterMember> = (
  v,
): v is ClassroomRosterMember => {
  if (!isClassroomMembership(v)) return false;
  const withStudent = v as unknown as { student?: unknown };
  return (
    record(withStudent.student) &&
    text(withStudent.student.id) &&
    text(withStudent.student.displayName)
  );
};

export const isStudentClassroomView: Guard<StudentClassroomView> = (
  v,
): v is StudentClassroomView =>
  record(v) &&
  text(v.id) &&
  text(v.teacherId) &&
  text(v.name) &&
  (v.description === null || text(v.description)) &&
  isCefrCodeOrNull(v.targetCefrLevel) &&
  isClassroomStatus(v.status) &&
  dateStringOrNull(v.archivedAt) &&
  dateString(v.createdAt) &&
  dateString(v.updatedAt);

export const isStudentClassroomMembership: Guard<StudentClassroomMembership> = (
  v,
): v is StudentClassroomMembership =>
  record(v) &&
  text(v.id) &&
  text(v.classroomId) &&
  text(v.studentId) &&
  isMembershipStatus(v.status) &&
  dateString(v.joinedAt) &&
  dateStringOrNull(v.removedAt) &&
  isStudentClassroomView(v.classroom);

export const isJoinCodeRotateResponse: Guard<JoinCodeRotateResponse> = (
  v,
): v is JoinCodeRotateResponse =>
  record(v) &&
  text(v.classroomId) &&
  text(v.code) &&
  /^[a-f0-9]{32}$/.test(v.code) &&
  dateString(v.expiresAt);

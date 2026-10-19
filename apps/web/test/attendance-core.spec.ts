import { expect, test } from '@playwright/test';
import {
  isAttendanceSessionStatus,
  isAttendanceStatus,
  isAttendanceClassInfo,
  isAttendanceSession,
  isAttendanceSessionListItem,
  isAttendanceRecord,
  isAttendanceRosterItem,
  isAttendanceSummary,
  isAttendanceDetailView,
  isStudentAttendanceHistoryItem,
} from '../src/lib/attendance-contracts';
import {
  isPathAllowedForRole,
  getDefaultLandingForRole,
} from '../src/lib/role-routing';
import { api } from '../src/lib/api-client';
import type {
  AttendanceDetailView,
  AttendanceRecord,
  AttendanceRosterItem,
  AttendanceSession,
  AttendanceSessionListItem,
  AttendanceSummary,
  StudentAttendanceHistoryItem,
} from '../src/lib/types';

test.describe('Attendance Domain Contracts & Runtime Type Guards', () => {
  const sampleClassInfo = {
    id: 'cls-1',
    name: 'Tiếng Anh Giao Tiếp B1',
  };

  const sampleSession: AttendanceSession = {
    id: 'att-sess-1',
    classroomId: 'cls-1',
    createdById: 'teacher-1',
    title: 'Buổi học từ vựng sáng thứ Hai',
    startsAt: '2026-10-19T08:00:00.000Z',
    status: 'OPEN',
    closedAt: null,
    createdAt: '2026-10-19T07:00:00.000Z',
    updatedAt: '2026-10-19T07:00:00.000Z',
  };

  const sampleRecord: AttendanceRecord = {
    sessionId: 'att-sess-1',
    studentId: 'student-1',
    status: 'PRESENT',
    note: 'Đến đúng giờ',
    markedById: 'teacher-1',
    createdAt: '2026-10-19T08:05:00.000Z',
    updatedAt: '2026-10-19T08:05:00.000Z',
  };

  const sampleSummary: AttendanceSummary = {
    total: 3,
    unmarked: 1,
    present: 1,
    absent: 0,
    late: 1,
    excused: 0,
  };

  test('isAttendanceSessionStatus validates OPEN and CLOSED', () => {
    expect(isAttendanceSessionStatus('OPEN')).toBe(true);
    expect(isAttendanceSessionStatus('CLOSED')).toBe(true);
    expect(isAttendanceSessionStatus('DRAFT')).toBe(false);
    expect(isAttendanceSessionStatus('ARCHIVED')).toBe(false);
    expect(isAttendanceSessionStatus(null)).toBe(false);
  });

  test('isAttendanceStatus validates PRESENT, ABSENT, LATE, EXCUSED', () => {
    expect(isAttendanceStatus('PRESENT')).toBe(true);
    expect(isAttendanceStatus('ABSENT')).toBe(true);
    expect(isAttendanceStatus('LATE')).toBe(true);
    expect(isAttendanceStatus('EXCUSED')).toBe(true);

    // Rejects lowercase or invalid strings
    expect(isAttendanceStatus('present')).toBe(false);
    expect(isAttendanceStatus('UNMARKED')).toBe(false);
    expect(isAttendanceStatus('UNKNOWN')).toBe(false);
    expect(isAttendanceStatus(undefined)).toBe(false);
  });

  test('isAttendanceClassInfo validates id and name', () => {
    expect(isAttendanceClassInfo(sampleClassInfo)).toBe(true);
    expect(isAttendanceClassInfo({ id: 'cls-1' })).toBe(false);
    expect(isAttendanceClassInfo(null)).toBe(false);
  });

  test('isAttendanceRecord validates attendance record fields', () => {
    expect(isAttendanceRecord(sampleRecord)).toBe(true);
    expect(isAttendanceRecord({ ...sampleRecord, note: null })).toBe(true);
    expect(isAttendanceRecord({ ...sampleRecord, status: 'INVALID' })).toBe(
      false,
    );
  });

  test('isAttendanceSession validates complete session data', () => {
    expect(isAttendanceSession(sampleSession)).toBe(true);

    // Closed session with closedAt
    expect(
      isAttendanceSession({
        ...sampleSession,
        status: 'CLOSED',
        closedAt: '2026-10-19T09:00:00.000Z',
      }),
    ).toBe(true);

    // Rejects missing title
    expect(isAttendanceSession({ ...sampleSession, title: undefined })).toBe(
      false,
    );

    // Rejects invalid date
    expect(
      isAttendanceSession({
        ...sampleSession,
        startsAt: 'invalid-date',
      }),
    ).toBe(false);
  });

  test('isAttendanceSessionListItem validates session with classroom info', () => {
    const listItem: AttendanceSessionListItem = {
      ...sampleSession,
      classroom: sampleClassInfo,
    };
    expect(isAttendanceSessionListItem(listItem)).toBe(true);

    // Rejects without classroom
    expect(isAttendanceSessionListItem(sampleSession)).toBe(false);
  });

  test('isAttendanceRosterItem accepts record: null as UNMARKED (never inferred absent)', () => {
    const unmarkedRosterItem: AttendanceRosterItem = {
      student: { id: 'student-2', displayName: 'Học viên A' },
      record: null,
    };
    expect(isAttendanceRosterItem(unmarkedRosterItem)).toBe(true);

    const markedRosterItem: AttendanceRosterItem = {
      student: { id: 'student-1', displayName: 'Học viên B' },
      record: sampleRecord,
    };
    expect(isAttendanceRosterItem(markedRosterItem)).toBe(true);

    // Rejects invalid record
    expect(
      isAttendanceRosterItem({
        student: { id: 'student-1', displayName: 'Học viên B' },
        record: { status: 'INVALID' },
      }),
    ).toBe(false);
  });

  test('isAttendanceSummary validates non-negative integer counters', () => {
    expect(isAttendanceSummary(sampleSummary)).toBe(true);

    // Total equation check: unmarked + present + absent + late + excused = 1 + 1 + 0 + 1 + 0 = 3
    expect(
      sampleSummary.unmarked +
        sampleSummary.present +
        sampleSummary.absent +
        sampleSummary.late +
        sampleSummary.excused,
    ).toBe(sampleSummary.total);

    // Rejects negative numbers
    expect(isAttendanceSummary({ ...sampleSummary, unmarked: -1 })).toBe(false);
    expect(isAttendanceSummary({ ...sampleSummary, present: '1' })).toBe(false);
  });

  test('isAttendanceDetailView validates complete detail envelope', () => {
    const detailView: AttendanceDetailView = {
      session: sampleSession,
      summary: sampleSummary,
      roster: {
        items: [
          {
            student: { id: 'student-1', displayName: 'Học viên B' },
            record: sampleRecord,
          },
          {
            student: { id: 'student-2', displayName: 'Học viên A' },
            record: null,
          },
        ],
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
      },
    };

    expect(isAttendanceDetailView(detailView)).toBe(true);
  });

  test('isStudentAttendanceHistoryItem validates student history record', () => {
    const historyItem: StudentAttendanceHistoryItem = {
      status: 'PRESENT',
      note: 'Học tốt',
      createdAt: '2026-10-19T08:05:00.000Z',
      updatedAt: '2026-10-19T08:05:00.000Z',
      session: {
        id: 'att-sess-1',
        title: 'Buổi học từ vựng sáng thứ Hai',
        startsAt: '2026-10-19T08:00:00.000Z',
        status: 'OPEN',
        closedAt: null,
        classroom: sampleClassInfo,
      },
    };

    expect(isStudentAttendanceHistoryItem(historyItem)).toBe(true);

    // Accepts null note
    expect(
      isStudentAttendanceHistoryItem({
        ...historyItem,
        note: null,
      }),
    ).toBe(true);
  });
});

test.describe('Attendance Role-Aware Path Enforcement', () => {
  test('teacher attendance paths are strictly TEACHER only', () => {
    expect(isPathAllowedForRole('/teacher/attendance', 'TEACHER')).toBe(true);
    expect(
      isPathAllowedForRole('/teacher/attendance/sess-123', 'TEACHER'),
    ).toBe(true);

    // Forbidden for STUDENT
    expect(isPathAllowedForRole('/teacher/attendance', 'STUDENT')).toBe(false);
    expect(
      isPathAllowedForRole('/teacher/attendance/sess-123', 'STUDENT'),
    ).toBe(false);

    // Forbidden for ADMIN
    expect(isPathAllowedForRole('/teacher/attendance', 'ADMIN')).toBe(false);
  });

  test('student attendance history path is strictly STUDENT only', () => {
    expect(isPathAllowedForRole('/attendance', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/attendance?page=2', 'STUDENT')).toBe(true);

    // Forbidden for TEACHER
    expect(isPathAllowedForRole('/attendance', 'TEACHER')).toBe(false);

    // Forbidden for ADMIN
    expect(isPathAllowedForRole('/attendance', 'ADMIN')).toBe(false);
  });

  test('default role landings route appropriately', () => {
    expect(getDefaultLandingForRole('TEACHER')).toBe('/teacher/classrooms');
    expect(getDefaultLandingForRole('STUDENT', 'B1')).toBe('/dashboard');
    expect(getDefaultLandingForRole('ADMIN')).toBe('/admin/content');
  });
});

test.describe('Attendance API Client Contract Conformance', () => {
  test('all 7 attendance API methods exist on api client', () => {
    expect(typeof api.createAttendanceSession).toBe('function');
    expect(typeof api.classroomAttendanceSessions).toBe('function');
    expect(typeof api.teacherAttendanceOverview).toBe('function');
    expect(typeof api.teacherAttendanceDetail).toBe('function');
    expect(typeof api.markAttendance).toBe('function');
    expect(typeof api.closeAttendanceSession).toBe('function');
    expect(typeof api.studentAttendanceHistory).toBe('function');
  });
});

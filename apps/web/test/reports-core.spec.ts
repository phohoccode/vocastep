import { expect, test } from '@playwright/test';
import {
  isReportPeriodView,
  isReportAssignmentMetrics,
  isReportAttendanceMetrics,
  isReportAttendanceSummary,
  isReportLearningMetrics,
  isReportUnavailable,
  isReportSummaryView,
  isReportStudentItem,
  isReportAssignmentItem,
  isReportAttendanceItem,
  isReportLearningItem,
} from '../src/lib/report-contracts';
import { isPathAllowedForRole } from '../src/lib/role-routing';
import { api } from '../src/lib/api-client';
import type {
  ReportPeriodView,
  ReportAssignmentMetrics,
  ReportAttendanceSummary,
  ReportLearningMetrics,
  ReportUnavailable,
  ReportSummaryView,
  ReportStudentItem,
  ReportAssignmentItem,
  ReportAttendanceItem,
  ReportLearningItem,
} from '../src/lib/types';

test.describe('Teacher Reports Contracts & Runtime Type Guards', () => {
  const samplePeriod: ReportPeriodView = {
    from: '2026-09-20T00:00:00.000Z',
    toExclusive: '2026-10-20T00:00:00.000Z',
    asOf: '2026-10-20T00:00:00.000Z',
    timezone: 'UTC',
  };

  const sampleAssignmentMetrics: ReportAssignmentMetrics = {
    availability: 'AVAILABLE',
    recipients: 10,
    completed: 8,
    overdue: 1,
    scoredRecipients: 7,
    completionPercent: 80,
    averageBestPercent: 85.5,
  };

  const sampleAttendanceSummary: ReportAttendanceSummary = {
    availability: 'AVAILABLE',
    sessions: 4,
    opportunities: 40,
    present: 32,
    late: 4,
    absent: 2,
    excused: 1,
    unmarked: 1,
    attendancePercent: 94.74,
  };

  const sampleLearningMetrics: ReportLearningMetrics = {
    availability: 'AVAILABLE',
    startedRuns: 25,
    completedRuns: 20,
    scoredRuns: 18,
    totalScore: 162,
    maxScore: 180,
    accuracyPercent: 90,
  };

  const sampleSelfStudy: ReportUnavailable = {
    availability: 'UNAVAILABLE',
    reason: 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE',
  };

  const sampleSummary: ReportSummaryView = {
    period: samplePeriod,
    classroomCount: 2,
    learnerCount: 15,
    assignments: sampleAssignmentMetrics,
    attendance: sampleAttendanceSummary,
    learning: sampleLearningMetrics,
    selfStudy: sampleSelfStudy,
  };

  test('isReportPeriodView validates UTC dates and timezone', () => {
    expect(isReportPeriodView(samplePeriod)).toBe(true);
    // Rejects non-UTC timezone
    expect(
      isReportPeriodView({
        ...samplePeriod,
        timezone: 'Asia/Ho_Chi_Minh' as 'UTC',
      }),
    ).toBe(false);
    // Rejects invalid date strings
    expect(isReportPeriodView({ ...samplePeriod, from: 'not-a-date' })).toBe(
      false,
    );
    expect(isReportPeriodView(null)).toBe(false);
  });

  test('isReportAssignmentMetrics validates counts and nullable percentages', () => {
    expect(isReportAssignmentMetrics(sampleAssignmentMetrics)).toBe(true);
    // Accepts null percentages when 0 recipients
    expect(
      isReportAssignmentMetrics({
        ...sampleAssignmentMetrics,
        recipients: 0,
        completed: 0,
        overdue: 0,
        scoredRecipients: 0,
        completionPercent: null,
        averageBestPercent: null,
      }),
    ).toBe(true);
    // Rejects negative numbers
    expect(
      isReportAssignmentMetrics({ ...sampleAssignmentMetrics, completed: -1 }),
    ).toBe(false);
    // Rejects non-AVAILABLE availability
    expect(
      isReportAssignmentMetrics({
        ...sampleAssignmentMetrics,
        availability: 'UNAVAILABLE' as unknown as 'AVAILABLE',
      }),
    ).toBe(false);
  });

  test('isReportAttendanceMetrics validates attendance fields and unmarked distinct from absent', () => {
    expect(isReportAttendanceMetrics(sampleAttendanceSummary)).toBe(true);
    // Opportunities = 0 yields null percent
    expect(
      isReportAttendanceMetrics({
        availability: 'AVAILABLE',
        opportunities: 0,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        unmarked: 0,
        attendancePercent: null,
      }),
    ).toBe(true);
    // Rejects missing unmarked field
    const missingUnmarked = { ...sampleAttendanceSummary };
    delete (missingUnmarked as { unmarked?: number }).unmarked;
    expect(isReportAttendanceMetrics(missingUnmarked)).toBe(false);
  });

  test('isReportAttendanceSummary requires sessions count', () => {
    expect(isReportAttendanceSummary(sampleAttendanceSummary)).toBe(true);
    const withoutSessions = { ...sampleAttendanceSummary };
    delete (withoutSessions as { sessions?: number }).sessions;
    expect(isReportAttendanceSummary(withoutSessions)).toBe(false);
  });

  test('isReportLearningMetrics validates run counts and nullable scores', () => {
    expect(isReportLearningMetrics(sampleLearningMetrics)).toBe(true);
    // Zero scored runs allows null scores
    expect(
      isReportLearningMetrics({
        availability: 'AVAILABLE',
        startedRuns: 1,
        completedRuns: 0,
        scoredRuns: 0,
        totalScore: null,
        maxScore: null,
        accuracyPercent: null,
      }),
    ).toBe(true);
  });

  test('isReportUnavailable requires exact UNAVAILABLE status and reason', () => {
    expect(isReportUnavailable(sampleSelfStudy)).toBe(true);
    expect(
      isReportUnavailable({
        availability: 'UNAVAILABLE',
        reason:
          'OTHER_REASON' as unknown as 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE',
      }),
    ).toBe(false);
  });

  test('isReportSummaryView validates complete summary projection', () => {
    expect(isReportSummaryView(sampleSummary)).toBe(true);
    expect(isReportSummaryView({ ...sampleSummary, classroomCount: -1 })).toBe(
      false,
    );
  });

  test('isReportStudentItem validates learner report without sessions field', () => {
    const studentAttendance = { ...sampleAttendanceSummary };
    delete (studentAttendance as { sessions?: number }).sessions;
    const studentItem: ReportStudentItem = {
      student: { id: 'stu-1', displayName: 'Nguyễn Văn An' },
      period: samplePeriod,
      assignments: sampleAssignmentMetrics,
      attendance: studentAttendance,
      learning: sampleLearningMetrics,
    };
    expect(isReportStudentItem(studentItem)).toBe(true);
    // Accepts valid student
    expect(
      isReportStudentItem({
        ...studentItem,
        student: { id: 'stu-2', displayName: 'Trần Thị Bình' },
      }),
    ).toBe(true);
    // Rejects null student
    expect(
      isReportStudentItem({
        ...studentItem,
        student: null as unknown as ReportStudentItem['student'],
      }),
    ).toBe(false);
  });

  test('isReportAssignmentItem validates flattened assignment metrics', () => {
    const assignmentItem: ReportAssignmentItem = {
      ...sampleAssignmentMetrics,
      assignment: {
        id: 'asg-1',
        title: 'Từ vựng Unit 1',
        status: 'PUBLISHED',
        dueAt: '2026-10-25T00:00:00.000Z',
        publishedAt: '2026-10-15T00:00:00.000Z',
      },
      period: samplePeriod,
    };
    expect(isReportAssignmentItem(assignmentItem)).toBe(true);
    // dueAt can be null
    expect(
      isReportAssignmentItem({
        ...assignmentItem,
        assignment: { ...assignmentItem.assignment, dueAt: null },
      }),
    ).toBe(true);
  });

  test('isReportAttendanceItem validates flattened meeting metrics', () => {
    const attendanceItem: ReportAttendanceItem = {
      ...sampleAttendanceSummary,
      session: {
        id: 'att-1',
        title: 'Buổi học thứ 3',
        status: 'OPEN',
        startsAt: '2026-10-19T08:00:00.000Z',
      },
      period: samplePeriod,
    };
    expect(isReportAttendanceItem(attendanceItem)).toBe(true);
  });

  test('isReportLearningItem validates topic, level and activity type', () => {
    const learningItem: ReportLearningItem = {
      topic: { id: 'top-1', title: 'Daily Routines' },
      level: 'B1',
      activityType: 'AUDIO_TO_WORD',
      period: samplePeriod,
      completedAttempts: 15,
      scoredAttempts: 12,
      totalScore: 108,
      maxScore: 120,
      accuracyPercent: 90,
    };
    expect(isReportLearningItem(learningItem)).toBe(true);
    // Rejects invalid CEFR code
    expect(
      isReportLearningItem({
        ...learningItem,
        level: 'INVALID' as unknown as ReportLearningItem['level'],
      }),
    ).toBe(false);
    // Rejects invalid activity type
    expect(
      isReportLearningItem({
        ...learningItem,
        activityType:
          'UNKNOWN_ACTIVITY' as unknown as ReportLearningItem['activityType'],
      }),
    ).toBe(false);
  });
});

test.describe('Role-based Routing for Teacher Reports', () => {
  test('isPathAllowedForRole restricts /teacher/reports to TEACHER only', () => {
    expect(isPathAllowedForRole('/teacher/reports', 'TEACHER')).toBe(true);
    expect(
      isPathAllowedForRole('/teacher/reports?classroomId=cls-1', 'TEACHER'),
    ).toBe(true);
    expect(isPathAllowedForRole('/teacher/reports', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/teacher/reports', 'ADMIN')).toBe(false);
  });
});

test.describe('API Client Reports URL and Query Serialization', () => {
  let capturedUrl: string | null = null;
  let capturedHeaders: Record<string, string> = {};

  const originalFetch = globalThis.fetch;

  test.beforeEach(() => {
    capturedUrl = null;
    capturedHeaders = {};
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      capturedUrl = typeof input === 'string' ? input : input.toString();
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: {
            period: {
              from: '2026-09-20T00:00:00.000Z',
              toExclusive: '2026-10-20T00:00:00.000Z',
              asOf: '2026-10-20T00:00:00.000Z',
              timezone: 'UTC',
            },
            classroomCount: 1,
            learnerCount: 10,
            assignments: {
              availability: 'AVAILABLE',
              recipients: 5,
              completed: 5,
              overdue: 0,
              scoredRecipients: 5,
              completionPercent: 100,
              averageBestPercent: 90,
            },
            attendance: {
              availability: 'AVAILABLE',
              sessions: 2,
              opportunities: 20,
              present: 18,
              late: 2,
              absent: 0,
              excused: 0,
              unmarked: 0,
              attendancePercent: 100,
            },
            learning: {
              availability: 'AVAILABLE',
              startedRuns: 10,
              completedRuns: 10,
              scoredRuns: 10,
              totalScore: 90,
              maxScore: 100,
              accuracyPercent: 90,
            },
            selfStudy: {
              availability: 'UNAVAILABLE',
              reason: 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE',
            },
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }) as unknown as typeof fetch;
  });

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('teacherReportOverview includes query params and bearer token', async () => {
    await api.teacherReportOverview('fake-token', {
      classroomId: 'cls-1',
      from: '2026-01-01',
      to: '2026-01-31',
    });

    expect(capturedUrl).toContain('/teacher/reports/overview?');
    expect(capturedUrl).toContain('classroomId=cls-1');
    expect(capturedUrl).toContain('from=2026-01-01');
    expect(capturedUrl).toContain('to=2026-01-31');
    expect(capturedHeaders['Authorization']).toBe('Bearer fake-token');
  });

  test('classroomReportSummary encodes classroomId and forwards dates', async () => {
    await api.classroomReportSummary('fake-token', 'cls/special-1', {
      from: '2026-05-01',
      to: '2026-05-15',
    });

    expect(capturedUrl).toContain(
      '/classrooms/cls%2Fspecial-1/reports/summary?',
    );
    expect(capturedUrl).toContain('from=2026-05-01');
    expect(capturedUrl).toContain('to=2026-05-15');
  });
});

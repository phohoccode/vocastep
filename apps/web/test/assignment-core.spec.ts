import { expect, test } from '@playwright/test';
import {
  isAssignmentStatus,
  isAssignmentProgressState,
  isAssignmentProgressDto,
  isTeacherAssignmentView,
  isTeacherAssignmentResultItem,
  isLearnerAssignmentView,
} from '../src/lib/assignment-contracts';
import {
  isPathAllowedForRole,
  resolveAuthDestination,
} from '../src/lib/role-routing';
import { api } from '../src/lib/api-client';
import { sessionFixture } from './learning-fixtures';
import type { Identity } from '../src/lib/types';

test.describe('Assignment Contracts & Runtime Type Guards', () => {
  test('isAssignmentStatus accepts valid statuses and rejects others', () => {
    expect(isAssignmentStatus('DRAFT')).toBe(true);
    expect(isAssignmentStatus('PUBLISHED')).toBe(true);
    expect(isAssignmentStatus('ARCHIVED')).toBe(true);

    expect(isAssignmentStatus('ACTIVE')).toBe(false);
    expect(isAssignmentStatus('DELETED')).toBe(false);
    expect(isAssignmentStatus('')).toBe(false);
    expect(isAssignmentStatus(null)).toBe(false);
    expect(isAssignmentStatus(123)).toBe(false);
  });

  test('isAssignmentProgressState accepts valid states and rejects others', () => {
    expect(isAssignmentProgressState('AVAILABLE')).toBe(true);
    expect(isAssignmentProgressState('IN_PROGRESS')).toBe(true);
    expect(isAssignmentProgressState('COMPLETED')).toBe(true);

    expect(isAssignmentProgressState('NOT_STARTED')).toBe(false);
    expect(isAssignmentProgressState('DONE')).toBe(false);
    expect(isAssignmentProgressState(null)).toBe(false);
  });

  const validProgressDto = {
    state: 'COMPLETED',
    isOverdue: false,
    runsStarted: 2,
    completedRuns: 2,
    mayStart: false,
    mayRetry: false,
    bestScore: 25,
    maxScore: 25,
    percent: 100,
    passed: true,
    completedAt: '2026-10-19T10:00:00.000Z',
  };

  test('isAssignmentProgressDto validates complete progress data', () => {
    expect(isAssignmentProgressDto(validProgressDto)).toBe(true);

    // Nullable metrics allowed
    expect(
      isAssignmentProgressDto({
        ...validProgressDto,
        state: 'AVAILABLE',
        bestScore: null,
        maxScore: null,
        percent: null,
        passed: null,
        completedAt: null,
      }),
    ).toBe(true);

    // Rejects negative runs
    expect(
      isAssignmentProgressDto({
        ...validProgressDto,
        runsStarted: -1,
      }),
    ).toBe(false);

    // Rejects invalid percent
    expect(
      isAssignmentProgressDto({
        ...validProgressDto,
        percent: 105,
      }),
    ).toBe(false);

    // Rejects invalid state
    expect(
      isAssignmentProgressDto({
        ...validProgressDto,
        state: 'UNKNOWN',
      }),
    ).toBe(false);
  });

  const validTeacherAssignment = {
    id: 'asg-1',
    teacherId: 'teacher-1',
    topicId: 'topic-1',
    title: 'Từ vựng Gia đình B1',
    instructions: 'Hãy hoàn thành trước thứ Sáu',
    targetCefrLevel: 'B1',
    dueAt: '2026-10-25T17:00:00.000Z',
    maxRuns: 3,
    passPercent: 80,
    status: 'PUBLISHED',
    publishedAt: '2026-10-19T08:00:00.000Z',
    archivedAt: null,
    createdAt: '2026-10-19T08:00:00.000Z',
    updatedAt: '2026-10-19T08:00:00.000Z',
    topic: {
      id: 'topic-1',
      slug: 'family-b1',
      title: 'Family and Friends',
      cefrLevel: 'B1',
    },
    classroomTargets: [
      {
        classroomId: 'cls-1',
        classroom: {
          id: 'cls-1',
          name: 'Lớp 10A1',
          status: 'ACTIVE',
        },
      },
    ],
    studentTargets: [
      {
        studentId: 'stu-1',
        student: {
          id: 'stu-1',
          displayName: 'Nguyễn Văn An',
        },
      },
    ],
  };

  test('isTeacherAssignmentView validates complete teacher assignment shape', () => {
    expect(isTeacherAssignmentView(validTeacherAssignment)).toBe(true);

    // With null instructions, dueAt, passPercent, and empty targets
    expect(
      isTeacherAssignmentView({
        ...validTeacherAssignment,
        instructions: null,
        dueAt: null,
        passPercent: null,
        classroomTargets: [],
        studentTargets: [],
      }),
    ).toBe(true);

    // Rejects missing required topic
    expect(
      isTeacherAssignmentView({
        ...validTeacherAssignment,
        topic: null,
      }),
    ).toBe(false);

    // Rejects invalid maxRuns
    expect(
      isTeacherAssignmentView({
        ...validTeacherAssignment,
        maxRuns: 0,
      }),
    ).toBe(false);
  });

  test('isTeacherAssignmentResultItem validates student progress item', () => {
    const validResult = {
      student: {
        id: 'stu-1',
        displayName: 'Nguyễn Văn An',
      },
      progress: validProgressDto,
    };

    expect(isTeacherAssignmentResultItem(validResult)).toBe(true);

    expect(
      isTeacherAssignmentResultItem({
        ...validResult,
        student: null,
      }),
    ).toBe(false);

    expect(
      isTeacherAssignmentResultItem({
        ...validResult,
        progress: { ...validProgressDto, runsStarted: 'invalid' },
      }),
    ).toBe(false);
  });

  test('isLearnerAssignmentView validates learner view without leaking other students', () => {
    const validLearnerView = {
      id: 'asg-1',
      title: 'Từ vựng Gia đình B1',
      instructions: 'Hoàn thành trước hạn',
      topic: {
        id: 'topic-1',
        slug: 'family-b1',
        title: 'Family and Friends',
        cefrLevel: 'B1',
      },
      targetCefrLevel: 'B1',
      dueAt: '2026-10-25T17:00:00.000Z',
      maxRuns: 3,
      passPercent: 80,
      publishedAt: '2026-10-19T08:00:00.000Z',
      progress: validProgressDto,
      latestSessionId: 'sess-123',
    };

    expect(isLearnerAssignmentView(validLearnerView)).toBe(true);

    // With null latestSessionId and null instructions
    expect(
      isLearnerAssignmentView({
        ...validLearnerView,
        instructions: null,
        latestSessionId: null,
      }),
    ).toBe(true);

    // Rejects missing progress
    expect(
      isLearnerAssignmentView({
        ...validLearnerView,
        progress: null,
      }),
    ).toBe(false);
  });
});

test.describe('Role-based Routing for Assignments', () => {
  test('isPathAllowedForRole accurately enforces assignment route permissions', () => {
    // TEACHER permissions
    expect(isPathAllowedForRole('/teacher/assignments', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/teacher/assignments/asg-1', 'TEACHER')).toBe(
      true,
    );
    expect(isPathAllowedForRole('/assignments', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/assignments/asg-1', 'TEACHER')).toBe(false);

    // STUDENT permissions
    expect(isPathAllowedForRole('/assignments', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/assignments/asg-1', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/teacher/assignments', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/teacher/assignments/asg-1', 'STUDENT')).toBe(
      false,
    );

    // ADMIN permissions (neither teacher assignments nor student assignments)
    expect(isPathAllowedForRole('/teacher/assignments', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/assignments', 'ADMIN')).toBe(false);
  });

  test('resolveAuthDestination safely handles role-aware assignment redirects', () => {
    const teacherUser: Identity = {
      id: 'teacher-1',
      email: 'teacher@vocastep.test',
      displayName: 'Thầy Bình',
      role: 'TEACHER',
      learnerProfile: null,
    };

    const studentUser: Identity = {
      id: 'student-1',
      email: 'student@vocastep.test',
      displayName: 'Học viên Mai',
      role: 'STUDENT',
      learnerProfile: { selectedCefrLevel: 'B1' },
    };

    // Teacher accessing teacher assignment route
    expect(
      resolveAuthDestination(teacherUser, '/teacher/assignments/asg-1'),
    ).toBe('/teacher/assignments/asg-1');

    // Teacher cannot access learner /assignments; falls back safely
    expect(resolveAuthDestination(teacherUser, '/assignments')).toBe(
      '/teacher/classrooms',
    );

    // Student accessing student assignment route
    expect(resolveAuthDestination(studentUser, '/assignments')).toBe(
      '/assignments',
    );
    expect(resolveAuthDestination(studentUser, '/assignments/asg-1')).toBe(
      '/assignments/asg-1',
    );

    // Student cannot access teacher assignments; falls back safely
    expect(resolveAuthDestination(studentUser, '/teacher/assignments')).toBe(
      '/dashboard',
    );
  });
});

test.describe('API Client Assignment Contract Mapping', () => {
  const originalFetch = globalThis.fetch;

  test('teacherAssignments sends correct query params and auth header', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Assignments retrieved',
          data: [],
          meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      await api.teacherAssignments('mock-token-xyz', {
        status: 'PUBLISHED',
        classroomId: 'cls-123',
        search: 'Gia đình',
        page: 2,
        limit: 15,
      });

      expect(capturedUrl).toContain('/teacher/assignments?');
      expect(capturedUrl).toContain('status=PUBLISHED');
      expect(capturedUrl).toContain('classroomId=cls-123');
      expect(capturedUrl).toContain('search=Gia+%C4%91%C3%ACnh');
      expect(capturedUrl).toContain('page=2');
      expect(capturedUrl).toContain('limit=15');
      expect(
        capturedHeaders.Authorization || capturedHeaders.authorization,
      ).toBe('Bearer mock-token-xyz');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('publishAssignment posts to /publish with empty body', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody = '';

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedMethod = init?.method || 'GET';
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Assignment published',
          data: {
            id: 'asg-1',
            teacherId: 't-1',
            topicId: 'top-1',
            title: 'Test Assignment',
            instructions: null,
            targetCefrLevel: 'A2',
            dueAt: '2026-10-30T00:00:00.000Z',
            maxRuns: 2,
            passPercent: 70,
            status: 'PUBLISHED',
            publishedAt: '2026-10-19T00:00:00.000Z',
            archivedAt: null,
            createdAt: '2026-10-19T00:00:00.000Z',
            updatedAt: '2026-10-19T00:00:00.000Z',
            topic: {
              id: 'top-1',
              slug: 'top-1',
              title: 'Top 1',
              cefrLevel: 'A2',
            },
            classroomTargets: [],
            studentTargets: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      await api.publishAssignment('mock-token-xyz', 'asg-1');
      expect(capturedUrl).toContain('/teacher/assignments/asg-1/publish');
      expect(capturedMethod).toBe('POST');
      expect(capturedBody).toBe('{}');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('startAssignment sends retry flag when requested', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const mockSession = sessionFixture();

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Assignment started',
          data: mockSession,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      // First call without retry
      await api.startAssignment('mock-token-xyz', 'asg-1', false);
      expect(capturedUrl).toContain('/learner/assignments/asg-1/start');
      expect(capturedBody).toBe('{}');

      // Second call with retry = true
      await api.startAssignment('mock-token-xyz', 'asg-1', true);
      expect(JSON.parse(capturedBody)).toEqual({ retry: true });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

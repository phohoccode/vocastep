import { expect, test } from '@playwright/test';
import {
  isClassroomTeacherView,
  isClassroomRosterMember,
  isStudentClassroomView,
  isStudentClassroomMembership,
  isJoinCodeRotateResponse,
} from '../src/lib/classroom-contracts';
import {
  isPathAllowedForRole,
  getDefaultLandingForRole,
  resolveAuthDestination,
} from '../src/lib/role-routing';
import { api } from '../src/lib/api-client';
import type { Identity } from '../src/lib/types';

test.describe('Classroom Contracts & Runtime Type Guards', () => {
  const validTeacherClass = {
    id: 'cls-1',
    teacherId: 'teacher-1',
    name: 'Tiếng Anh Giao Tiếp B1',
    description: 'Lớp học luyện từ vựng B1',
    targetCefrLevel: 'B1',
    status: 'ACTIVE',
    archivedAt: null,
    createdAt: '2026-10-19T00:00:00.000Z',
    updatedAt: '2026-10-19T00:00:00.000Z',
    joinCodeEnabled: true,
    joinCodeExpiresAt: '2026-10-26T00:00:00.000Z',
    joinCodeRotatedAt: '2026-10-19T00:00:00.000Z',
    _count: { memberships: 5 },
  };

  test('isClassroomTeacherView validates complete teacher classroom data', () => {
    expect(isClassroomTeacherView(validTeacherClass)).toBe(true);

    // With null description and null targetCefrLevel
    expect(
      isClassroomTeacherView({
        ...validTeacherClass,
        description: null,
        targetCefrLevel: null,
      }),
    ).toBe(true);

    // Rejects invalid status
    expect(
      isClassroomTeacherView({
        ...validTeacherClass,
        status: 'DELETED',
      }),
    ).toBe(false);

    // Rejects invalid target level
    expect(
      isClassroomTeacherView({
        ...validTeacherClass,
        targetCefrLevel: 'INVALID_LEVEL',
      }),
    ).toBe(false);

    // Rejects missing _count
    expect(
      isClassroomTeacherView({
        ...validTeacherClass,
        _count: undefined,
      }),
    ).toBe(false);
  });

  test('isClassroomRosterMember validates roster member items', () => {
    const validMember = {
      id: 'mem-1',
      classroomId: 'cls-1',
      studentId: 'student-1',
      status: 'ACTIVE',
      joinedAt: '2026-10-19T00:00:00.000Z',
      removedAt: null,
      student: {
        id: 'student-1',
        displayName: 'Nguyễn Văn An',
      },
    };

    expect(isClassroomRosterMember(validMember)).toBe(true);

    // Rejects invalid membership status
    expect(
      isClassroomRosterMember({
        ...validMember,
        status: 'SUSPENDED',
      }),
    ).toBe(false);

    // Rejects missing student object
    expect(
      isClassroomRosterMember({
        ...validMember,
        student: undefined,
      }),
    ).toBe(false);
  });

  test('isStudentClassroomView and isStudentClassroomMembership validate student views', () => {
    const validStudentClass = {
      id: 'cls-1',
      teacherId: 'teacher-1',
      name: 'Lớp A2 Cơ Bản',
      description: null,
      targetCefrLevel: 'A2',
      status: 'ACTIVE',
      archivedAt: null,
      createdAt: '2026-10-19T00:00:00.000Z',
      updatedAt: '2026-10-19T00:00:00.000Z',
    };

    expect(isStudentClassroomView(validStudentClass)).toBe(true);

    const validMembership = {
      id: 'mem-1',
      classroomId: 'cls-1',
      studentId: 'student-1',
      status: 'ACTIVE',
      joinedAt: '2026-10-19T00:00:00.000Z',
      removedAt: null,
      classroom: validStudentClass,
    };

    expect(isStudentClassroomMembership(validMembership)).toBe(true);

    // Rejects malformed classroom inside membership
    expect(
      isStudentClassroomMembership({
        ...validMembership,
        classroom: { invalid: true },
      }),
    ).toBe(false);
  });

  test('isJoinCodeRotateResponse validates 32-hex plaintext codes', () => {
    const validRotate = {
      classroomId: 'cls-1',
      code: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
      expiresAt: '2026-10-26T00:00:00.000Z',
    };

    expect(isJoinCodeRotateResponse(validRotate)).toBe(true);

    // Rejects non-hex characters
    expect(
      isJoinCodeRotateResponse({
        ...validRotate,
        code: 'z1b2c3d4e5f60718293a4b5c6d7e8f90',
      }),
    ).toBe(false);

    // Rejects wrong length (31 chars)
    expect(
      isJoinCodeRotateResponse({
        ...validRotate,
        code: 'a1b2c3d4e5f60718293a4b5c6d7e8f9',
      }),
    ).toBe(false);

    // Rejects uppercase (code must be lowercase hex per backend normalization)
    expect(
      isJoinCodeRotateResponse({
        ...validRotate,
        code: 'A1B2C3D4E5F60718293A4B5C6D7E8F90',
      }),
    ).toBe(false);
  });
});

test.describe('Role-based Routing for Teacher & Classrooms', () => {
  test('isPathAllowedForRole accurately distinguishes teacher, student, and admin routes', () => {
    // TEACHER path permissions
    expect(isPathAllowedForRole('/teacher', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/teacher/classrooms', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/teacher/classrooms/cls-1', 'TEACHER')).toBe(
      true,
    );
    expect(isPathAllowedForRole('/topics', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/levels', 'TEACHER')).toBe(true);

    // TEACHER is forbidden from student-only and admin-only routes
    expect(isPathAllowedForRole('/dashboard', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/learning/sess-1', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/classrooms', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/admin/content', 'TEACHER')).toBe(false);

    // STUDENT path permissions
    expect(isPathAllowedForRole('/classrooms', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/classrooms/cls-1', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/dashboard', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/teacher/classrooms', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/admin/content', 'STUDENT')).toBe(false);

    // ADMIN path permissions
    expect(isPathAllowedForRole('/admin/content', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/teacher/classrooms', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/classrooms', 'ADMIN')).toBe(false);
  });

  test('getDefaultLandingForRole routes TEACHER to /teacher/classrooms', () => {
    expect(getDefaultLandingForRole('TEACHER')).toBe('/teacher/classrooms');
    expect(getDefaultLandingForRole('ADMIN')).toBe('/admin/content');
    expect(getDefaultLandingForRole('STUDENT', 'B1')).toBe('/dashboard');
    expect(getDefaultLandingForRole('STUDENT', null)).toBe('/levels');
  });

  test('resolveAuthDestination safely handles TEACHER post-auth redirects', () => {
    const teacherUser: Identity = {
      id: 'teacher-1',
      email: 'teacher@vocastep.test',
      displayName: 'Cô Hương',
      role: 'TEACHER',
      learnerProfile: null,
    };

    // Safe next pointing to teacher route
    expect(
      resolveAuthDestination(teacherUser, '/teacher/classrooms/cls-1'),
    ).toBe('/teacher/classrooms/cls-1');

    // Forbidden next pointing to /dashboard falls back to /teacher/classrooms
    expect(resolveAuthDestination(teacherUser, '/dashboard')).toBe(
      '/teacher/classrooms',
    );

    // Forbidden next pointing to /admin/content falls back to /teacher/classrooms
    expect(resolveAuthDestination(teacherUser, '/admin/content')).toBe(
      '/teacher/classrooms',
    );

    // External URL rejected
    expect(
      resolveAuthDestination(teacherUser, 'https://evil.example.com'),
    ).toBe('/teacher/classrooms');
  });
});

test.describe('API Client Classroom Contract Mapping', () => {
  const originalFetch = globalThis.fetch;

  test('teacherClassrooms sends correct query params and auth header', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Classrooms retrieved',
          data: [],
          meta: { page: 2, limit: 10, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      const res = await api.teacherClassrooms('test-token', {
        status: 'ACTIVE',
        page: 2,
        limit: 10,
      });

      expect(capturedUrl).toContain(
        '/classrooms?status=ACTIVE&page=2&limit=10',
      );
      expect(capturedHeaders['Authorization']).toBe('Bearer test-token');
      expect(res.data).toEqual([]);
      expect(res.meta?.page).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('joinClassroom trims and lowercases code in request body', async () => {
    let capturedBody = '';
    let capturedMethod = '';

    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      capturedMethod = init?.method || '';
      capturedBody = String(init?.body || '');
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Classroom joined',
          data: {
            id: 'mem-1',
            classroomId: 'cls-1',
            studentId: 'student-1',
            status: 'ACTIVE',
            joinedAt: '2026-10-19T00:00:00.000Z',
            removedAt: null,
            classroom: {
              id: 'cls-1',
              teacherId: 'teacher-1',
              name: 'Lớp Học Thử',
              description: null,
              targetCefrLevel: null,
              status: 'ACTIVE',
              archivedAt: null,
              createdAt: '2026-10-19T00:00:00.000Z',
              updatedAt: '2026-10-19T00:00:00.000Z',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      const res = await api.joinClassroom(
        'test-student-token',
        '  A1B2C3D4E5F60718293A4B5C6D7E8F90  ',
      );

      expect(capturedMethod).toBe('POST');
      const parsedBody = JSON.parse(capturedBody);
      expect(parsedBody.code).toBe('a1b2c3d4e5f60718293a4b5c6d7e8f90');
      expect(res.data.id).toBe('mem-1');
      expect(res.data.classroom.name).toBe('Lớp Học Thử');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

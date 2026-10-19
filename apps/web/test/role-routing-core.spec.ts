import { expect, test } from '@playwright/test';
import {
  isPathAllowedForRole,
  getDefaultLandingForRole,
  resolveAuthDestination,
} from '../src/lib/role-routing';
import { errorMessage } from '../src/components/ui';
import { ApiClientError } from '../src/lib/api-client';
import type { Identity } from '../src/lib/types';

const studentUser: Identity = {
  id: 'student-1',
  email: 'student@example.test',
  displayName: 'Student One',
  role: 'STUDENT',
  learnerProfile: { selectedCefrLevel: 'B1' },
};

const studentNoLevel: Identity = {
  id: 'student-2',
  email: 'newbie@example.test',
  displayName: 'Student Two',
  role: 'STUDENT',
  learnerProfile: null,
};

const adminUser: Identity = {
  id: 'admin-1',
  email: 'admin@example.test',
  displayName: 'Admin User',
  role: 'ADMIN',
  learnerProfile: null,
};

const teacherUser: Identity = {
  id: 'teacher-1',
  email: 'teacher@example.test',
  displayName: 'Teacher User',
  role: 'TEACHER',
  learnerProfile: null,
};

test.describe('Role-based path permission checks (isPathAllowedForRole)', () => {
  test('STUDENT can access learner dashboard, levels, topics, learning sessions, but NOT admin paths or auth forms', () => {
    expect(isPathAllowedForRole('/dashboard', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/levels', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/topics', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/topics/fruits', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/learning/session-123', 'STUDENT')).toBe(true);
    expect(isPathAllowedForRole('/', 'STUDENT')).toBe(true);

    // Forbidden for STUDENT
    expect(isPathAllowedForRole('/admin', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/admin/content', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/admin/content/media', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/login', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/register', 'STUDENT')).toBe(false);
  });

  test('ADMIN can access Content Studio, public catalog, but NOT student-only /dashboard or /learning/*', () => {
    expect(isPathAllowedForRole('/admin', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/admin/content', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/admin/content/entries', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/admin/content/media', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/topics', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/levels', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/', 'ADMIN')).toBe(true);

    // Student-only: calls /learner/* or /learning/* which backend LearnerGuard rejects with 403
    expect(isPathAllowedForRole('/dashboard', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/dashboard/progress', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/learning/session-123', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/login', 'ADMIN')).toBe(false);
    expect(isPathAllowedForRole('/register', 'ADMIN')).toBe(false);
  });

  test('TEACHER can access public catalog, but NOT admin or student-only routes', () => {
    expect(isPathAllowedForRole('/topics', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/levels', 'TEACHER')).toBe(true);
    expect(isPathAllowedForRole('/', 'TEACHER')).toBe(true);

    // Forbidden for TEACHER
    expect(isPathAllowedForRole('/admin', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/admin/content', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/dashboard', 'TEACHER')).toBe(false);
    expect(isPathAllowedForRole('/learning/session-123', 'TEACHER')).toBe(
      false,
    );
    expect(isPathAllowedForRole('/login', 'TEACHER')).toBe(false);
  });
});

test.describe('Default landing resolution by role (getDefaultLandingForRole)', () => {
  test('ADMIN defaults to /admin/content', () => {
    expect(getDefaultLandingForRole('ADMIN')).toBe('/admin/content');
  });

  test('TEACHER defaults to /teacher/classrooms (teacher workspace landing)', () => {
    expect(getDefaultLandingForRole('TEACHER')).toBe('/teacher/classrooms');
  });

  test('STUDENT with chosen level defaults to /dashboard', () => {
    expect(getDefaultLandingForRole('STUDENT', 'B1')).toBe('/dashboard');
  });

  test('STUDENT without chosen level defaults to /levels for onboarding', () => {
    expect(getDefaultLandingForRole('STUDENT', null)).toBe('/levels');
  });
});

test.describe('Role-aware destination resolver (resolveAuthDestination)', () => {
  test('unauthenticated user returns /login', () => {
    expect(resolveAuthDestination(null, '/topics')).toBe('/login');
    expect(resolveAuthDestination(undefined, '/dashboard')).toBe('/login');
  });

  test('ADMIN landing resolution: goes to /admin/content or valid admin next path; never /dashboard', () => {
    // No next -> /admin/content
    expect(resolveAuthDestination(adminUser, null)).toBe('/admin/content');
    expect(resolveAuthDestination(adminUser, '')).toBe('/admin/content');

    // Valid admin next -> respected
    expect(resolveAuthDestination(adminUser, '/admin/content/media')).toBe(
      '/admin/content/media',
    );
    expect(resolveAuthDestination(adminUser, '/admin/content/entries')).toBe(
      '/admin/content/entries',
    );

    // Next is student-only -> rejected, falls back to /admin/content
    expect(resolveAuthDestination(adminUser, '/dashboard')).toBe(
      '/admin/content',
    );
    expect(resolveAuthDestination(adminUser, '/learning/sess-1')).toBe(
      '/admin/content',
    );

    // Next is auth loop -> rejected, falls back to /admin/content
    expect(resolveAuthDestination(adminUser, '/login')).toBe('/admin/content');
    expect(resolveAuthDestination(adminUser, '/register')).toBe(
      '/admin/content',
    );

    // Next is external URL -> rejected, falls back to /admin/content
    expect(
      resolveAuthDestination(adminUser, 'https://attacker.test/phish'),
    ).toBe('/admin/content');
    expect(resolveAuthDestination(adminUser, '//attacker.test')).toBe(
      '/admin/content',
    );
    expect(resolveAuthDestination(adminUser, '/\\bad')).toBe('/admin/content');
  });

  test('STUDENT landing resolution: goes to /dashboard or /levels; rejects admin next', () => {
    // Returning student with level -> /dashboard
    expect(resolveAuthDestination(studentUser, null)).toBe('/dashboard');

    // New student without level -> /levels
    expect(resolveAuthDestination(studentNoLevel, null, null)).toBe('/levels');

    // Valid student next -> respected
    expect(resolveAuthDestination(studentUser, '/topics/animals')).toBe(
      '/topics/animals',
    );
    expect(resolveAuthDestination(studentUser, '/learning/sess-1')).toBe(
      '/learning/sess-1',
    );

    // Next is admin -> rejected, falls back to student landing
    expect(resolveAuthDestination(studentUser, '/admin/content')).toBe(
      '/dashboard',
    );
    expect(resolveAuthDestination(studentNoLevel, '/admin/content', null)).toBe(
      '/levels',
    );

    // External URL -> rejected
    expect(resolveAuthDestination(studentUser, 'https://malicious.org')).toBe(
      '/dashboard',
    );
  });

  test('TEACHER landing resolution: falls back safely to /teacher/classrooms; rejects admin and student-only paths', () => {
    expect(resolveAuthDestination(teacherUser, null)).toBe(
      '/teacher/classrooms',
    );
    expect(resolveAuthDestination(teacherUser, '/admin/content')).toBe(
      '/teacher/classrooms',
    );
    expect(resolveAuthDestination(teacherUser, '/dashboard')).toBe(
      '/teacher/classrooms',
    );
    expect(resolveAuthDestination(teacherUser, '/topics')).toBe('/topics');
  });
});

test.describe('Accurate error messaging (errorMessage)', () => {
  test('HTTP 403 Forbidden explains lack of account permission and does NOT reference WEB_ORIGIN', () => {
    const error403 = new ApiClientError(403, 'FORBIDDEN', 'Forbidden resource');
    const msg = errorMessage(error403);

    expect(msg).toContain('không có quyền');
    expect(msg).not.toContain('WEB_ORIGIN');
    expect(msg).not.toContain('CORS');
  });

  test('HTTP 401 explains invalid session / login requirements', () => {
    const error401 = new ApiClientError(401, 'UNAUTHORIZED', 'Unauthorized');
    expect(errorMessage(error401, true)).toBe(
      'Không thể đăng nhập. Kiểm tra email và mật khẩu hoặc đăng nhập lại.',
    );
    expect(errorMessage(error401, false)).toBe(
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    );
  });

  test('Network error (status 0) explains server connection issues, not permission issues', () => {
    const errorNet = new ApiClientError(0, 'NETWORK_ERROR', 'Network down');
    expect(errorMessage(errorNet, false)).toContain(
      'Không thể kết nối tới máy chủ',
    );
    expect(errorMessage(errorNet, true)).toContain(
      'Không thể kết nối tới dịch vụ xác thực',
    );
    expect(errorMessage(errorNet)).not.toContain('không có quyền');
  });

  test('Server errors (500, 503) and validation errors map safely without exposing secrets', () => {
    const err500 = new ApiClientError(
      500,
      'HTTP_ERROR',
      'Internal server error',
    );
    expect(errorMessage(err500)).toBe(
      'Máy chủ chưa khả dụng. Vui lòng thử lại sau.',
    );

    const err404 = new ApiClientError(404, 'NOT_FOUND', 'Not found');
    expect(errorMessage(err404)).toBe('Nội dung này không còn khả dụng.');

    const err422 = new ApiClientError(
      422,
      'VALIDATION_ERROR',
      'Validation error',
    );
    expect(errorMessage(err422)).toBe(
      'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bên dưới.',
    );

    expect(errorMessage(new Error('raw error'))).toBe(
      'Không thể tải dữ liệu. Vui lòng thử lại.',
    );
  });
});

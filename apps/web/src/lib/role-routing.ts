import type { CefrCode, Identity, UserRole } from './types';
import { safeNextPath } from './safe-next';

export type Role = UserRole;

/**
 * Checks if a destination path is allowed for a given user role.
 * - STUDENT: can access learner dashboard, levels, topics, learning sessions, student classrooms. Cannot access /admin/* or /teacher/*.
 * - ADMIN: can access Content Studio (/admin/*), topics, levels. Cannot access student-only or teacher-only routes.
 * - TEACHER: can access teacher classrooms (/teacher/*), topics, levels. Cannot access /admin/* or student-only /dashboard, /learning/*, /classrooms.
 */
export function isPathAllowedForRole(path: string, role: UserRole): boolean {
  // Disallow auth routes as redirect destinations
  if (/^\/(login|register)(\/|\?|#|$)/.test(path)) {
    return false;
  }

  // Admin routes: strictly ADMIN only
  if (path === '/admin' || path.startsWith('/admin/')) {
    return role === 'ADMIN';
  }

  // Teacher routes: strictly TEACHER only (enforced by backend TeacherGuard)
  if (path === '/teacher' || path.startsWith('/teacher/')) {
    return role === 'TEACHER';
  }

  // Student-only routes: strictly STUDENT only (enforced by backend LearnerGuard)
  if (path === '/dashboard' || path.startsWith('/dashboard/')) {
    return role === 'STUDENT';
  }
  if (path === '/learning' || path.startsWith('/learning/')) {
    return role === 'STUDENT';
  }
  if (path === '/classrooms' || path.startsWith('/classrooms/')) {
    return role === 'STUDENT';
  }
  if (path === '/assignments' || path.startsWith('/assignments/')) {
    return role === 'STUDENT';
  }
  if (path === '/attendance' || path.startsWith('/attendance/')) {
    return role === 'STUDENT';
  }

  // Public/shared content routes: /topics, /levels, /
  return true;
}

/**
 * Gets the default landing route for an authenticated user role.
 * - STUDENT: /dashboard if CEFR level is chosen, otherwise /levels to pick a target level.
 * - ADMIN: /admin/content (supported Admin Content Studio landing).
 * - TEACHER: /teacher/classrooms (supported Teacher Classroom workspace).
 */
export function getDefaultLandingForRole(
  role: UserRole,
  level?: CefrCode | null,
): string {
  switch (role) {
    case 'ADMIN':
      return '/admin/content';
    case 'TEACHER':
      return '/teacher/classrooms';
    case 'STUDENT':
    default:
      return level ? '/dashboard' : '/levels';
  }
}

/**
 * Resolves the post-authentication destination path.
 * Validates that:
 * 1. The user identity is present and role is recognized.
 * 2. Next path (if present) is internal and safe against open redirect attacks.
 * 3. Next path is compatible with the user's role.
 * Falls back safely to the role default landing page.
 */
export function resolveAuthDestination(
  user: Identity | null | undefined,
  nextPath: string | null | undefined,
  level?: CefrCode | null,
): string {
  if (!user) {
    return '/login';
  }

  const effectiveLevel =
    level ?? user.learnerProfile?.selectedCefrLevel ?? null;
  const safeNext = safeNextPath(nextPath);
  if (safeNext && isPathAllowedForRole(safeNext, user.role)) {
    return safeNext;
  }

  return getDefaultLandingForRole(user.role, effectiveLevel);
}

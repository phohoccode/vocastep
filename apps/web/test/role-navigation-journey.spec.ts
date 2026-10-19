import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope } from './admin-fixtures';

const CEFR_LEVELS = [
  { code: 'PRE_A1', label: 'Pre-A1', sortOrder: 1, description: 'Beginner' },
  { code: 'A1', label: 'A1', sortOrder: 2, description: 'Elementary' },
  { code: 'A2', label: 'A2', sortOrder: 3, description: 'Pre-intermediate' },
  { code: 'B1', label: 'B1', sortOrder: 4, description: 'Intermediate' },
  { code: 'B2', label: 'B2', sortOrder: 5, description: 'Upper-intermediate' },
  { code: 'C1', label: 'C1', sortOrder: 6, description: 'Advanced' },
  { code: 'C2', label: 'C2', sortOrder: 7, description: 'Proficiency' },
];

async function setupCommonRoutes(page: import('@playwright/test').Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({
      json: envelope(CEFR_LEVELS),
    }),
  );

  await page.route('**/api/v1/topics?*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 1 }),
    }),
  );

  await page.route('**/api/v1/admin/topics?*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 10, total: 0, totalPages: 1 }),
    }),
  );
}

test.describe('Role-aware navigation and 403 authorization UX (mocked API)', () => {
  test('ADMIN user lands on /admin/content by default, not on student dashboard', async ({
    page,
  }) => {
    await setupCommonRoutes(page);

    // Initial state: anonymous on /login
    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({
        status: 401,
        json: { success: false, statusCode: 401, message: 'No active session' },
      }),
    );

    // Mock login endpoint returning valid AccessSession for ADMIN
    await page.route('**/api/v1/auth/login', (route) =>
      route.fulfill({
        json: envelope({
          user: {
            id: 'admin-1',
            email: 'admin@vocastep.test',
            displayName: 'Admin Editor',
            role: 'ADMIN',
            learnerProfile: null,
          },
          accessToken: 'test-admin-token',
          tokenType: 'Bearer',
          expiresIn: 900,
        }),
      }),
    );

    // Mock /me endpoint for subsequent checks
    await page.route('**/api/v1/auth/me', (route) =>
      route.fulfill({
        json: envelope({
          id: 'admin-1',
          email: 'admin@vocastep.test',
          displayName: 'Admin Editor',
          role: 'ADMIN',
          learnerProfile: null,
        }),
      }),
    );

    // Open login page and submit
    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@vocastep.test');
    await page.getByLabel('Mật khẩu').fill('password123');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    // Verify redirected to /admin/content, NOT /dashboard or /levels
    await expect(page).toHaveURL('/admin/content');
    await expect(
      page.getByRole('heading', { name: 'Chủ đề từ vựng' }),
    ).toBeVisible();
  });

  test('ADMIN logging in with next=/dashboard falls back to /admin/content safely', async ({
    page,
  }) => {
    await setupCommonRoutes(page);

    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({
        status: 401,
        json: { success: false, statusCode: 401, message: 'No active session' },
      }),
    );

    await page.route('**/api/v1/auth/login', (route) =>
      route.fulfill({
        json: envelope({
          user: {
            id: 'admin-1',
            email: 'admin@vocastep.test',
            displayName: 'Admin Editor',
            role: 'ADMIN',
            learnerProfile: null,
          },
          accessToken: 'test-admin-token',
          tokenType: 'Bearer',
          expiresIn: 900,
        }),
      }),
    );

    await page.route('**/api/v1/auth/me', (route) =>
      route.fulfill({
        json: envelope({
          id: 'admin-1',
          email: 'admin@vocastep.test',
          displayName: 'Admin Editor',
          role: 'ADMIN',
          learnerProfile: null,
        }),
      }),
    );

    // Navigate to login with next=/dashboard
    await page.goto('/login?next=%2Fdashboard');
    await page.getByLabel('Email').fill('admin@vocastep.test');
    await page.getByLabel('Mật khẩu').fill('password123');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    // Verify safe fallback: student-only /dashboard is rejected for ADMIN, goes to /admin/content
    await expect(page).toHaveURL('/admin/content');
  });

  test('ADMIN directly visiting /dashboard renders Admin Notice Card and makes ZERO learner API calls', async ({
    page,
  }) => {
    let learnerApiCalls = 0;
    await page.route('**/api/v1/learner/**', (route) => {
      learnerApiCalls++;
      return route.fulfill({
        status: 403,
        json: {
          success: false,
          statusCode: 403,
          message: 'Forbidden resource',
          error: { code: 'FORBIDDEN' },
        },
      });
    });

    await setupCommonRoutes(page);
    await auth(page, 'ADMIN');

    await page.goto('/dashboard');

    // Admin Notice Card must be visible
    await expect(
      page.getByRole('heading', {
        name: 'Bảng tổng quan học tập dành cho học viên',
      }),
    ).toBeVisible();
    await expect(
      page.getByText('Bạn đang đăng nhập với tài khoản Quản trị viên (ADMIN)'),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Đến Content Studio' }),
    ).toBeVisible();

    // Zero student-only calls should have been made
    expect(learnerApiCalls).toBe(0);
  });

  test('STUDENT logging in with next=/admin/content falls back safely to learner experience', async ({
    page,
  }) => {
    await setupCommonRoutes(page);

    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({
        status: 401,
        json: { success: false, statusCode: 401, message: 'No active session' },
      }),
    );

    await page.route('**/api/v1/auth/login', (route) =>
      route.fulfill({
        json: envelope({
          user: {
            id: 'student-1',
            email: 'student@vocastep.test',
            displayName: 'Learner User',
            role: 'STUDENT',
            learnerProfile: { selectedCefrLevel: 'A1' },
          },
          accessToken: 'test-student-token',
          tokenType: 'Bearer',
          expiresIn: 900,
        }),
      }),
    );

    await page.route('**/api/v1/auth/me', (route) =>
      route.fulfill({
        json: envelope({
          id: 'student-1',
          email: 'student@vocastep.test',
          displayName: 'Learner User',
          role: 'STUDENT',
          learnerProfile: { selectedCefrLevel: 'A1' },
        }),
      }),
    );

    // Mock learner APIs in case /dashboard is loaded
    await page.route('**/api/v1/learner/dashboard', (route) =>
      route.fulfill({
        json: envelope({
          summary: {
            topicsStarted: 0,
            topicsCompleted: 0,
            completionPercentage: null,
            activitiesCompleted: 0,
            activeSessions: 0,
            completedSessions: 0,
            abandonedSessions: 0,
            accuracyPercent: null,
            totalScore: null,
            maxScore: null,
          },
          recentSessions: [],
        }),
      }),
    );
    await page.route('**/api/v1/learner/progress*', (route) =>
      route.fulfill({
        json: envelope(
          {
            levels: CEFR_LEVELS.map((l) => ({
              level: l,
              topicsStarted: 0,
              topicsCompleted: 0,
            })),
            topics: [],
          },
          { page: 1, limit: 12, total: 0, totalPages: 1 },
        ),
      }),
    );
    await page.route('**/api/v1/learner/review-words*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 1 }),
      }),
    );

    // Try logging in with forbidden admin next
    await page.goto('/login?next=%2Fadmin%2Fcontent');
    await page.getByLabel('Email').fill('student@vocastep.test');
    await page.getByLabel('Mật khẩu').fill('password123');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    // Verify student is not sent to /admin/content; falls back to /dashboard
    await expect(page).toHaveURL('/dashboard');
  });

  test('Role-separated navigation: ADMIN does not see Tổng quan; STUDENT does not see Content Studio', async ({
    page,
  }) => {
    await setupCommonRoutes(page);

    // 1. As ADMIN viewing public page /topics
    await auth(page, 'ADMIN');
    await page.goto('/levels');

    // Admin sees Content Studio link, but NOT Tổng quan (/dashboard)
    await expect(
      page.getByRole('link', { name: 'Content Studio' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tổng quan' })).toHaveCount(0);

    // 2. As STUDENT viewing /levels
    await auth(page, 'STUDENT');
    await page.goto('/levels');

    // Student sees Tổng quan (/dashboard), but NOT Content Studio
    await expect(page.getByRole('link', { name: 'Tổng quan' })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Content Studio' }),
    ).toHaveCount(0);
  });

  test('HTTP 403 Forbidden displays truthful permission message and NO reference to WEB_ORIGIN', async ({
    page,
  }) => {
    // Intercept cefr-levels to return a genuine 403
    await page.route('**/api/v1/cefr-levels', (route) =>
      route.fulfill({
        status: 403,
        json: {
          success: false,
          statusCode: 403,
          message: 'Forbidden resource',
          error: { code: 'FORBIDDEN' },
        },
      }),
    );
    await auth(page, 'STUDENT');

    await page.goto('/levels');

    // Target application ErrorNotice alert, ignoring Next.js route announcer
    const alert = page.locator('[role="alert"]:not(#__next-route-announcer__)');
    await expect(alert).toBeVisible();

    // Must NOT contain WEB_ORIGIN or CORS
    const alertText = await alert.textContent();
    expect(alertText).toContain('không có quyền');
    expect(alertText).not.toContain('WEB_ORIGIN');
    expect(alertText).not.toContain('CORS');

    // Must NOT contain infinite retry button for 403
    await expect(alert.getByRole('button', { name: 'Thử lại' })).toHaveCount(0);
  });

  test('Network failure (status 0) displays connection failure message with retry button', async ({
    page,
  }) => {
    // Force network failure on levels fetch
    await page.route('**/api/v1/cefr-levels', (route) => route.abort('failed'));
    await auth(page, 'STUDENT');

    await page.goto('/levels');

    const alert = page.locator('[role="alert"]:not(#__next-route-announcer__)');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Không thể kết nối');

    // Retry button must be present for recoverable network failure
    await expect(alert.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  });

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 900 },
    { width: 1280, height: 900 },
  ]) {
    test(`Admin notice on /dashboard reflows without horizontal overflow at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await setupCommonRoutes(page);
      await auth(page, 'ADMIN');

      await page.goto('/dashboard');

      await expect(
        page.getByRole('heading', {
          name: 'Bảng tổng quan học tập dành cho học viên',
        }),
      ).toBeVisible();

      // Check no horizontal overflow
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      const clientWidth = await page.evaluate(
        () => document.documentElement.clientWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
});

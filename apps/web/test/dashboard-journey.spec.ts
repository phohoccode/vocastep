import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, failure } from './admin-fixtures';
import type {
  LearnerDashboardData,
  LearnerProgressData,
  LearnerReviewWord,
  LearnerSessionItem,
} from '../src/lib/types';

// Synthetic browser-only learner fixtures for testing UI behavior without MariaDB
const sampleActiveSession: LearnerSessionItem = {
  id: 'active-session-123',
  status: 'ACTIVE',
  topic: {
    id: 'topic-food',
    slug: 'everyday-food',
    title: 'Thực phẩm hàng ngày',
    level: {
      code: 'A1',
      label: 'A1',
      sortOrder: 1,
      description: 'Cơ bản',
    },
  },
  startedAt: '2026-10-19T10:00:00.000Z',
  completedAt: null,
  lastActivityAt: '2026-10-19T10:20:00.000Z',
  completedActivities: 3,
  totalScore: null,
  maxScore: null,
  accuracyPercent: null,
};

const sampleCompletedSession: LearnerSessionItem = {
  id: 'completed-session-456',
  status: 'COMPLETED',
  topic: {
    id: 'topic-animals',
    slug: 'familiar-animals',
    title: 'Động vật quen thuộc',
    level: {
      code: 'A1',
      label: 'A1',
      sortOrder: 1,
      description: 'Cơ bản',
    },
  },
  startedAt: '2026-10-19T09:00:00.000Z',
  completedAt: '2026-10-19T09:18:00.000Z',
  lastActivityAt: '2026-10-19T09:18:00.000Z',
  completedActivities: 5,
  totalScore: 24,
  maxScore: 25,
  accuracyPercent: 96,
};

const samplePopulatedDashboard: LearnerDashboardData = {
  summary: {
    hasActivity: true,
    startedSessions: 4,
    activeSessions: 1,
    completedSessions: 2,
    abandonedSessions: 1,
    completedActivities: 13,
    startedTopics: 3,
    completedTopics: 2,
    scoredCompletedSessions: 2,
    topicCompletionPercent: 66.67,
    totalScore: 48,
    maxScore: 50,
    accuracyPercent: 96,
    lastActivityAt: '2026-10-19T10:20:00.000Z',
  },
  recentSessions: [sampleActiveSession, sampleCompletedSession],
};

const sampleEmptyDashboard: LearnerDashboardData = {
  summary: {
    hasActivity: false,
    startedSessions: 0,
    activeSessions: 0,
    completedSessions: 0,
    abandonedSessions: 0,
    completedActivities: 0,
    startedTopics: 0,
    completedTopics: 0,
    scoredCompletedSessions: 0,
    topicCompletionPercent: null,
    totalScore: null,
    maxScore: null,
    accuracyPercent: null,
    lastActivityAt: null,
  },
  recentSessions: [],
};

const sampleProgressData: LearnerProgressData = {
  levels: [
    {
      level: {
        code: 'PRE_A1',
        label: 'Pre-A1',
        sortOrder: 0,
        description: 'Khởi đầu',
      },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
    {
      level: { code: 'A1', label: 'A1', sortOrder: 1, description: 'Cơ bản' },
      hasActivity: true,
      startedSessions: 4,
      activeSessions: 1,
      completedSessions: 2,
      abandonedSessions: 1,
      completedActivities: 13,
      startedTopics: 3,
      completedTopics: 2,
      scoredCompletedSessions: 2,
      topicCompletionPercent: 66.67,
      totalScore: 48,
      maxScore: 50,
      accuracyPercent: 96,
      lastActivityAt: '2026-10-19T10:20:00.000Z',
    },
    {
      level: { code: 'A2', label: 'A2', sortOrder: 2, description: 'Sơ cấp' },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
    {
      level: {
        code: 'B1',
        label: 'B1',
        sortOrder: 3,
        description: 'Trung cấp',
      },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
    {
      level: {
        code: 'B2',
        label: 'B2',
        sortOrder: 4,
        description: 'Trung cấp trên',
      },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
    {
      level: { code: 'C1', label: 'C1', sortOrder: 5, description: 'Cao cấp' },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
    {
      level: {
        code: 'C2',
        label: 'C2',
        sortOrder: 6,
        description: 'Thành thạo',
      },
      hasActivity: false,
      startedSessions: 0,
      activeSessions: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      completedActivities: 0,
      startedTopics: 0,
      completedTopics: 0,
      scoredCompletedSessions: 0,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      accuracyPercent: null,
      lastActivityAt: null,
    },
  ],
  topics: [
    {
      topic: {
        id: 'topic-food',
        slug: 'everyday-food',
        title: 'Thực phẩm hàng ngày',
        level: { code: 'A1', label: 'A1', sortOrder: 1, description: 'Cơ bản' },
      },
      hasActivity: true,
      startedSessions: 2,
      activeSessions: 1,
      completedSessions: 1,
      abandonedSessions: 0,
      completedActivities: 8,
      startedTopics: 1,
      completedTopics: 1,
      scoredCompletedSessions: 1,
      topicCompletionPercent: 100,
      totalScore: 24,
      maxScore: 25,
      accuracyPercent: 96,
      lastActivityAt: '2026-10-19T10:20:00.000Z',
    },
  ],
};

const sampleReviewWords: LearnerReviewWord[] = [
  {
    senseId: 'sense-apple',
    entryId: 'entry-apple',
    headword: 'apple',
    meaningVi: 'quả táo',
    level: { code: 'A1', label: 'A1', sortOrder: 1, description: 'Cơ bản' },
    incorrectFirstAnswers: 2,
    lastIncorrectAt: '2026-10-19T10:05:00.000Z',
    topics: [
      {
        id: 'topic-food',
        slug: 'everyday-food',
        title: 'Thực phẩm hàng ngày',
        level: { code: 'A1', label: 'A1', sortOrder: 1, description: 'Cơ bản' },
      },
    ],
  },
];

async function mockLearnerApi(
  page: Page,
  options: {
    dashboard?: LearnerDashboardData;
    progress?: LearnerProgressData;
    reviewWords?: LearnerReviewWord[];
    errorStatus?: number;
  } = {},
) {
  const dashData = options.dashboard ?? samplePopulatedDashboard;
  const progData = options.progress ?? sampleProgressData;
  const revData = options.reviewWords ?? sampleReviewWords;

  await page.route('**/api/v1/learner/**', async (route) => {
    if (options.errorStatus) {
      return route.fulfill({
        status: options.errorStatus,
        json: failure(options.errorStatus),
      });
    }

    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/dashboard')) {
      return route.fulfill({ json: envelope(dashData) });
    }
    if (url.pathname.endsWith('/progress')) {
      return route.fulfill({
        json: envelope(progData, {
          page: 1,
          limit: 20,
          total: progData.topics.length,
          totalPages: 1,
        }),
      });
    }
    if (url.pathname.endsWith('/review-words')) {
      return route.fulfill({
        json: envelope(revData, {
          page: 1,
          limit: 20,
          total: revData.length,
          totalPages: 1,
        }),
      });
    }

    return route.fulfill({ status: 404, json: failure(404) });
  });
}

test.describe('learner dashboard journey (mocked API)', () => {
  test('unauthenticated users navigating to /dashboard are redirected to /login with safe next query', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({ status: 401, json: failure(401) }),
    );
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  });

  test('dashboard renders full metrics, populated recent sessions, CEFR progress, and review words', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await mockLearnerApi(page);

    await page.goto('/dashboard');

    // Heading and greeting
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Chào mừng trở lại',
    );
    await expect(page.getByText('Chỉ số học tập tổng quan')).toBeVisible();

    // Summary Metrics
    await expect(page.getByText('Chủ đề đã học')).toBeVisible();
    await expect(page.getByText('3', { exact: true })).toBeVisible(); // startedTopics
    await expect(page.getByText('2 đã hoàn thành')).toBeVisible(); // completedTopics
    await expect(page.getByText('66.67%')).toBeVisible(); // topicCompletionPercent

    await expect(page.getByText('Hoạt động hoàn thành')).toBeVisible();
    await expect(page.getByText('13', { exact: true })).toBeVisible(); // completedActivities

    await expect(page.getByText('Tổng phiên học')).toBeVisible();
    await expect(page.getByText('4', { exact: true })).toBeVisible(); // startedSessions

    await expect(page.getByText('Độ chính xác lần đầu')).toBeVisible();
    await expect(page.getByText('96%', { exact: true })).toBeVisible(); // accuracyPercent
    await expect(page.getByText('48/50 điểm hoàn tất')).toBeVisible();

    // Primary action: Resume active session
    await expect(
      page.getByRole('link', { name: 'Tiếp tục học ngay' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Tiếp tục học ngay' }),
    ).toHaveAttribute('href', '/learning/active-session-123');
    await expect(
      page.getByText('Đã hoàn thành 3/5 hoạt động học.'),
    ).toBeVisible();

    // Recent Sessions list
    await expect(page.getByText('Phiên học gần đây')).toBeVisible();
    await expect(
      page.locator('h3:has-text("Thực phẩm hàng ngày")'),
    ).toBeVisible();
    await expect(
      page.locator('h3:has-text("Động vật quen thuộc")'),
    ).toBeVisible();
    await expect(page.getByText('Điểm: 24/25 (96%)')).toBeVisible();

    // CEFR Level progress
    await expect(page.getByText('Tiến độ theo trình độ CEFR')).toBeVisible();
    await expect(page.getByRole('button', { name: /^A1\b/ })).toBeVisible();

    // Words to review
    await expect(page.getByText('Từ vựng cần ôn tập')).toBeVisible();
    await expect(page.getByText('apple', { exact: true })).toBeVisible();
    await expect(page.getByText('quả táo')).toBeVisible();
    await expect(page.getByText('2 lần chưa đúng')).toBeVisible();
  });

  test('empty learner state displays truthful empty states and start-learning call-to-action', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await mockLearnerApi(page, {
      dashboard: sampleEmptyDashboard,
      progress: {
        levels: sampleProgressData.levels.map((l) => ({
          ...l,
          hasActivity: false,
        })),
        topics: [],
      },
      reviewWords: [],
    });

    await page.goto('/dashboard');

    // No resumable session -> Primary action is "Khám phá chủ đề"
    await expect(
      page.getByRole('link', { name: 'Tiếp tục học ngay' }),
    ).toHaveCount(0);
    const exploreBtn = page.getByRole('link', {
      name: 'Khám phá chủ đề',
      exact: true,
    });
    await expect(exploreBtn).toBeVisible();
    await expect(exploreBtn).toHaveAttribute('href', '/topics');

    // Metric cards show 0 and "Chưa có"
    await expect(page.getByText('Chưa có', { exact: true })).toBeVisible();

    // Empty Recent Sessions
    await expect(page.getByText('Bạn chưa có phiên học nào')).toBeVisible();

    // Empty Review Words
    await expect(page.getByText('Không có từ vựng cần ôn tập')).toBeVisible();
  });

  test('continue learning appears ONLY when a resumable active session exists', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    // Only completed sessions in recentSessions
    await mockLearnerApi(page, {
      dashboard: {
        ...samplePopulatedDashboard,
        recentSessions: [sampleCompletedSession],
      },
    });

    await page.goto('/dashboard');
    // Should NOT show "Tiếp tục học ngay"
    await expect(
      page.getByRole('link', { name: 'Tiếp tục học ngay' }),
    ).toHaveCount(0);
    // Should show "Khám phá chủ đề"
    await expect(
      page.getByRole('link', { name: 'Khám phá chủ đề', exact: true }),
    ).toBeVisible();
  });

  test('recoverable network error displays error notice with retry button', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    let fail = true;
    await page.route('**/api/v1/learner/**', async (route) => {
      if (fail) {
        return route.fulfill({ status: 500, json: failure(500) });
      }
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/dashboard')) {
        return route.fulfill({ json: envelope(samplePopulatedDashboard) });
      }
      if (url.pathname.endsWith('/progress')) {
        return route.fulfill({
          json: envelope(sampleProgressData, {
            page: 1,
            limit: 20,
            total: sampleProgressData.topics.length,
            totalPages: 1,
          }),
        });
      }
      if (url.pathname.endsWith('/review-words')) {
        return route.fulfill({
          json: envelope(sampleReviewWords, {
            page: 1,
            limit: 20,
            total: sampleReviewWords.length,
            totalPages: 1,
          }),
        });
      }
      return route.fulfill({ status: 404, json: failure(404) });
    });

    await page.goto('/dashboard');

    // Shows error notice
    await expect(
      page.getByText('Máy chủ chưa khả dụng. Vui lòng thử lại sau.'),
    ).toBeVisible();
    const retryBtn = page.getByRole('button', { name: 'Thử lại' });
    await expect(retryBtn).toBeVisible();

    // Unblock API and retry
    fail = false;
    await retryBtn.click();

    // Dashboard successfully renders
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Chào mừng trở lại',
    );
    await expect(page.getByText('Chỉ số học tập tổng quan')).toBeVisible();
  });

  test('review words section links to topic review and shows mistake count', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await mockLearnerApi(page);

    await page.goto('/dashboard');

    await expect(page.getByText('apple', { exact: true })).toBeVisible();
    await expect(page.getByText('quả táo')).toBeVisible();
    await expect(page.getByText('2 lần chưa đúng')).toBeVisible();
    const topicReviewLink = page.getByRole('link', { name: 'Ôn theo chủ đề' });
    await expect(topicReviewLink).toBeVisible();
    await expect(topicReviewLink).toHaveAttribute(
      'href',
      '/topics/everyday-food',
    );
  });

  for (const width of [375, 768, 1280]) {
    test(`dashboard layout reflows with no horizontal overflow at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await auth(page, 'STUDENT');
      await mockLearnerApi(page);

      await page.goto('/dashboard');

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);

      // Verify all visible buttons have accessible labels
      for (const button of await page.getByRole('button').all()) {
        if (await button.isVisible()) {
          await expect(button).toHaveAccessibleName(/.+/);
        }
      }
    });
  }
});

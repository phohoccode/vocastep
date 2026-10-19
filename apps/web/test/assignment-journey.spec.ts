import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope } from './admin-fixtures';
import { sessionFixture } from './learning-fixtures';
import type {
  ClassroomTeacherView,
  LearnerAssignmentView,
  TeacherAssignmentResultItem,
  TeacherAssignmentView,
  Topic,
} from '../src/lib/types';

// Isolated mock fixtures for browser tests (never touches production DB)
const CEFR_LEVELS = [
  { code: 'PRE_A1', label: 'Pre-A1', sortOrder: 1, description: 'Beginner' },
  { code: 'A1', label: 'A1', sortOrder: 2, description: 'Elementary' },
  { code: 'A2', label: 'A2', sortOrder: 3, description: 'Pre-intermediate' },
  { code: 'B1', label: 'B1', sortOrder: 4, description: 'Intermediate' },
  { code: 'B2', label: 'B2', sortOrder: 5, description: 'Upper-intermediate' },
  { code: 'C1', label: 'C1', sortOrder: 6, description: 'Advanced' },
  { code: 'C2', label: 'C2', sortOrder: 7, description: 'Proficiency' },
];

const SAMPLE_TOPIC: Topic = {
  id: 'topic-1',
  slug: 'family-and-home',
  title: 'Gia đình & Mái ấm',
  description: 'Từ vựng chủ đề gia đình',
  level: {
    code: 'A2',
    label: 'A2',
    sortOrder: 3,
    description: 'Pre-intermediate',
  },
  publishedAt: '2026-01-01T00:00:00.000Z',
  cover: null,
};

function sampleTeacherAssignment(
  overrides?: Partial<TeacherAssignmentView>,
): TeacherAssignmentView {
  return {
    id: 'asg-test-1',
    teacherId: 'teacher-1',
    topicId: 'topic-1',
    title: 'Bài tập Từ vựng Gia đình A2',
    instructions: 'Hãy hoàn thành trước thứ Sáu tới',
    targetCefrLevel: 'A2',
    dueAt: '2026-11-01T17:00:00.000Z',
    maxRuns: 3,
    passPercent: 75,
    status: 'PUBLISHED',
    publishedAt: '2026-10-19T08:00:00.000Z',
    archivedAt: null,
    createdAt: '2026-10-19T08:00:00.000Z',
    updatedAt: '2026-10-19T08:00:00.000Z',
    topic: {
      id: 'topic-1',
      slug: 'family-and-home',
      title: 'Gia đình & Mái ấm',
      cefrLevel: 'A2',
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
    ...overrides,
  };
}

function sampleDraftAssignment(): TeacherAssignmentView {
  return sampleTeacherAssignment({
    id: 'asg-draft-2',
    title: 'Bản nháp Ôn tập Động từ',
    status: 'DRAFT',
    publishedAt: null,
  });
}

function sampleLearnerAssignment(
  overrides?: Partial<LearnerAssignmentView>,
): LearnerAssignmentView {
  return {
    id: 'asg-test-1',
    title: 'Bài tập Từ vựng Gia đình A2',
    instructions: 'Hãy hoàn thành trước thứ Sáu tới',
    targetCefrLevel: 'A2',
    dueAt: '2026-11-01T17:00:00.000Z',
    maxRuns: 3,
    passPercent: 75,
    publishedAt: '2026-10-19T08:00:00.000Z',
    latestSessionId: null,
    topic: {
      id: 'topic-1',
      slug: 'family-and-home',
      title: 'Gia đình & Mái ấm',
      cefrLevel: 'A2',
    },
    progress: {
      state: 'AVAILABLE',
      isOverdue: false,
      runsStarted: 0,
      completedRuns: 0,
      mayStart: true,
      mayRetry: false,
      bestScore: null,
      maxScore: null,
      percent: null,
      passed: null,
      completedAt: null,
    },
    ...overrides,
  };
}

const SAMPLE_RESULTS: TeacherAssignmentResultItem[] = [
  {
    student: {
      id: 'stu-1',
      displayName: 'Nguyễn Văn An',
    },
    progress: {
      state: 'COMPLETED',
      isOverdue: false,
      runsStarted: 2,
      completedRuns: 2,
      mayStart: false,
      mayRetry: false,
      bestScore: 24,
      maxScore: 25,
      percent: 96,
      passed: true,
      completedAt: '2026-10-19T10:30:00.000Z',
    },
  },
  {
    student: {
      id: 'stu-2',
      displayName: 'Trần Thị Bình',
    },
    progress: {
      state: 'IN_PROGRESS',
      isOverdue: false,
      runsStarted: 1,
      completedRuns: 0,
      mayStart: true,
      mayRetry: false,
      bestScore: null,
      maxScore: null,
      percent: null,
      passed: null,
      completedAt: null,
    },
  },
];

async function setupCommonRoutes(page: Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({
      json: envelope(CEFR_LEVELS),
    }),
  );
  await page.route('**/api/v1/topics?*', (route) =>
    route.fulfill({
      json: envelope([SAMPLE_TOPIC]),
    }),
  );
  const sampleClassroom: ClassroomTeacherView = {
    id: 'cls-1',
    teacherId: 'teacher-1',
    name: 'Lớp 10A1',
    description: 'Lớp nâng cao',
    targetCefrLevel: 'A2',
    status: 'ACTIVE',
    archivedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    joinCodeEnabled: true,
    joinCodeExpiresAt: null,
    joinCodeRotatedAt: null,
    _count: { memberships: 2 },
  };
  await page.route('**/api/v1/classrooms?*', (route) =>
    route.fulfill({
      json: envelope([sampleClassroom]),
    }),
  );
  await page.route('**/api/v1/classrooms/cls-1/members?*', (route) =>
    route.fulfill({
      json: envelope([
        {
          id: 'mem-1',
          classroomId: 'cls-1',
          studentId: 'stu-1',
          status: 'ACTIVE',
          joinedAt: '2026-10-05T00:00:00.000Z',
          removedAt: null,
          student: { id: 'stu-1', displayName: 'Nguyễn Văn An' },
        },
      ]),
    }),
  );
  await page.route('**/api/v1/learning/sessions/*', (route) =>
    route.fulfill({
      json: envelope(sessionFixture()),
    }),
  );
}

test.describe('Teacher Assignment Management Journey (Mocked API)', () => {
  test('teacher assignment list displays status tabs, metadata cards, and badges', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonRoutes(page);

    const publishedAsg = sampleTeacherAssignment();
    const draftAsg = sampleDraftAssignment();

    await page.route('**/api/v1/teacher/assignments?*', (route) => {
      const url = route.request().url();
      if (url.includes('status=DRAFT')) {
        return route.fulfill({
          json: envelope([draftAsg], {
            page: 1,
            limit: 12,
            total: 1,
            totalPages: 1,
          }),
        });
      }
      return route.fulfill({
        json: envelope([publishedAsg, draftAsg], {
          page: 1,
          limit: 12,
          total: 2,
          totalPages: 1,
        }),
      });
    });

    await page.goto('/teacher/assignments');

    // Header check
    await expect(
      page.getByRole('heading', { name: 'Quản lý Bài tập' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Tạo bài tập mới' }),
    ).toBeVisible();

    // Published card content
    await expect(page.getByText('Bài tập Từ vựng Gia đình A2')).toBeVisible();
    await expect(page.getByText('Đã giao').first()).toBeVisible();
    await expect(
      page.getByText('Tối đa 3 lần · Đạt 75%').first(),
    ).toBeVisible();

    // Switch to Draft tab
    await page.getByRole('tab', { name: /Bản nháp/ }).click();
    await expect(page.getByText('Bản nháp Ôn tập Động từ')).toBeVisible();
  });

  test('teacher draft creation validates future due date and successfully creates draft', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonRoutes(page);

    let createCalled = false;

    await page.route('**/api/v1/teacher/assignments*', (route) => {
      if (route.request().method() === 'POST') {
        createCalled = true;
        const draft = sampleDraftAssignment();
        return route.fulfill({
          status: 201,
          json: envelope(draft),
        });
      }
      return route.fulfill({
        json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 0 }),
      });
    });

    await page.goto('/teacher/assignments');

    // Click CTA to open create dialog
    await page.getByRole('button', { name: 'Tạo bài tập mới' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Tạo bài tập mới' }),
    ).toBeVisible();

    // Fill form
    await page.getByLabel(/Tiêu đề bài tập/).fill('Bài tập Kiểm tra Tuần 1');
    await page
      .getByLabel(/Hướng dẫn làm bài/)
      .fill('Các em hoàn thành trước Chủ nhật');

    // Set future due date (2027)
    await page.getByLabel(/Hạn nộp bài/).fill('2027-12-31T23:59');

    // Submit
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();

    await expect(page.getByRole('dialog')).not.toBeVisible();
    expect(createCalled).toBe(true);
  });

  test('teacher assignment detail displays configuration, student results, and publish action', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonRoutes(page);

    const draftAsg = sampleDraftAssignment();

    await page.route('**/api/v1/teacher/assignments/asg-draft-2', (route) =>
      route.fulfill({
        json: envelope(draftAsg),
      }),
    );

    await page.route(
      '**/api/v1/teacher/assignments/asg-draft-2/results?*',
      (route) =>
        route.fulfill({
          json: envelope(SAMPLE_RESULTS, {
            page: 1,
            limit: 20,
            total: 2,
            totalPages: 1,
          }),
        }),
    );

    let publishCalled = false;
    await page.route(
      '**/api/v1/teacher/assignments/asg-draft-2/publish',
      (route) => {
        publishCalled = true;
        return route.fulfill({
          json: envelope({
            ...draftAsg,
            status: 'PUBLISHED',
            publishedAt: '2026-10-19T10:00:00.000Z',
          }),
        });
      },
    );

    await page.goto('/teacher/assignments/asg-draft-2');

    // Verify detail page elements
    await expect(
      page.getByRole('heading', { name: 'Bản nháp Ôn tập Động từ' }),
    ).toBeVisible();
    await expect(page.getByText('Bản nháp').first()).toBeVisible();

    // Student results section
    await expect(page.getByText('Tiến độ và Kết quả học viên')).toBeVisible();
    await expect(
      page.getByRole('cell', { name: 'Nguyễn Văn An' }),
    ).toBeVisible();
    await expect(page.getByRole('cell', { name: /96%/ })).toBeVisible();
    await expect(page.getByText('ĐẠT').first()).toBeVisible();
    await expect(
      page.getByRole('cell', { name: 'Trần Thị Bình' }),
    ).toBeVisible();

    // Publish action modal
    await page.getByRole('button', { name: 'Giao bài tập' }).click();
    await expect(
      page.getByRole('heading', { name: 'Xác nhận giao bài tập' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Xác nhận giao bài' }).click();

    expect(publishCalled).toBe(true);
  });
});

test.describe('Learner Assigned Work Journey (Mocked API)', () => {
  test('learner assignment list displays tasks and starts learning session', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await setupCommonRoutes(page);

    const activeLearnerAsg = sampleLearnerAssignment();

    await page.route('**/api/v1/learner/assignments?*', (route) =>
      route.fulfill({
        json: envelope([activeLearnerAsg], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      }),
    );

    const mockSession = sessionFixture();
    let startCalled = false;

    await page.route(
      '**/api/v1/learner/assignments/asg-test-1/start',
      (route) => {
        startCalled = true;
        return route.fulfill({
          status: 201,
          json: envelope(mockSession),
        });
      },
    );

    await page.goto('/assignments');

    // Header and cards
    await expect(
      page.getByRole('heading', { name: 'Bài tập được giao' }),
    ).toBeVisible();
    await expect(page.getByText('Bài tập Từ vựng Gia đình A2')).toBeVisible();
    await expect(page.getByText('Chưa làm').first()).toBeVisible();

    // Start button
    const startBtn = page.getByRole('button', { name: 'Bắt đầu làm bài' });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    expect(startCalled).toBe(true);
    // Verified redirection to learning session runner
    await expect(page).toHaveURL(new RegExp(`/learning/${mockSession.id}`));
  });

  test('learner assignment detail allows retrying when runs remain', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await setupCommonRoutes(page);

    const completedLearnerAsg = sampleLearnerAssignment({
      progress: {
        state: 'COMPLETED',
        isOverdue: false,
        runsStarted: 1,
        completedRuns: 1,
        mayStart: false,
        mayRetry: true,
        bestScore: 20,
        maxScore: 25,
        percent: 80,
        passed: true,
        completedAt: '2026-10-18T10:00:00.000Z',
      },
    });

    await page.route('**/api/v1/learner/assignments/asg-test-1', (route) =>
      route.fulfill({
        json: envelope(completedLearnerAsg),
      }),
    );

    const mockSession = sessionFixture();
    let retryCalled = false;

    await page.route(
      '**/api/v1/learner/assignments/asg-test-1/start',
      (route) => {
        const body = route.request().postDataJSON();
        if (body?.retry === true) {
          retryCalled = true;
        }
        return route.fulfill({
          status: 201,
          json: envelope(mockSession),
        });
      },
    );

    await page.goto('/assignments/asg-test-1');

    await expect(
      page.getByRole('heading', { name: 'Bài tập Từ vựng Gia đình A2' }),
    ).toBeVisible();
    await expect(page.getByText('ĐÃ ĐẠT TIÊU CHUẨN').first()).toBeVisible();
    await expect(page.getByText('80%')).toBeVisible();

    // Retry CTA
    const retryBtn = page.getByRole('button', { name: /Làm lại bài/ });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();

    expect(retryCalled).toBe(true);
    await expect(page).toHaveURL(new RegExp(`/learning/${mockSession.id}`));
  });
});

import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope } from './admin-fixtures';
import type {
  ClassroomTeacherView,
  ReportAssignmentItem,
  ReportAttendanceItem,
  ReportLearningItem,
  ReportStudentItem,
  ReportSummaryView,
} from '../src/lib/types';

const CEFR_LEVELS = [
  { code: 'PRE_A1', label: 'Pre-A1', sortOrder: 1, description: 'Beginner' },
  { code: 'A1', label: 'A1', sortOrder: 2, description: 'Elementary' },
  { code: 'A2', label: 'A2', sortOrder: 3, description: 'Pre-intermediate' },
  { code: 'B1', label: 'B1', sortOrder: 4, description: 'Intermediate' },
  { code: 'B2', label: 'B2', sortOrder: 5, description: 'Upper-intermediate' },
  { code: 'C1', label: 'C1', sortOrder: 6, description: 'Advanced' },
  { code: 'C2', label: 'C2', sortOrder: 7, description: 'Proficiency' },
];

const SAMPLE_CLASSROOMS: ClassroomTeacherView[] = [
  {
    id: 'cls-1',
    teacherId: 'teacher-1',
    name: 'Lớp 10A1 Chuyên Anh',
    description: 'Lớp nâng cao từ vựng',
    targetCefrLevel: 'B1',
    status: 'ACTIVE',
    archivedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    joinCodeEnabled: true,
    joinCodeExpiresAt: null,
    joinCodeRotatedAt: null,
    _count: { memberships: 2 },
  },
  {
    id: 'cls-2',
    teacherId: 'teacher-1',
    name: 'Lớp Luyện Thi A2',
    description: 'Luyện thi cơ bản',
    targetCefrLevel: 'A2',
    status: 'ACTIVE',
    archivedAt: null,
    createdAt: '2026-10-05T00:00:00.000Z',
    updatedAt: '2026-10-05T00:00:00.000Z',
    joinCodeEnabled: false,
    joinCodeExpiresAt: null,
    joinCodeRotatedAt: null,
    _count: { memberships: 5 },
  },
];

const SAMPLE_OVERVIEW_SUMMARY: ReportSummaryView = {
  period: {
    from: '2026-09-20T00:00:00.000Z',
    toExclusive: '2026-10-20T00:00:00.000Z',
    asOf: '2026-10-20T00:00:00.000Z',
    timezone: 'UTC',
  },
  classroomCount: 2,
  learnerCount: 7,
  assignments: {
    availability: 'AVAILABLE',
    recipients: 14,
    completed: 10,
    overdue: 2,
    scoredRecipients: 9,
    completionPercent: 71.43,
    averageBestPercent: 82.5,
  },
  attendance: {
    availability: 'AVAILABLE',
    sessions: 4,
    opportunities: 28,
    present: 22,
    late: 3,
    absent: 2,
    excused: 1,
    unmarked: 0,
    attendancePercent: 92.59,
  },
  learning: {
    availability: 'AVAILABLE',
    startedRuns: 30,
    completedRuns: 24,
    scoredRuns: 22,
    totalScore: 198,
    maxScore: 220,
    accuracyPercent: 90.0,
  },
  selfStudy: {
    availability: 'UNAVAILABLE',
    reason: 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE',
  },
};

const SAMPLE_STUDENTS: ReportStudentItem[] = [
  {
    student: { id: 'stu-1', displayName: 'Nguyễn Văn An' },
    period: SAMPLE_OVERVIEW_SUMMARY.period,
    assignments: {
      availability: 'AVAILABLE',
      recipients: 2,
      completed: 2,
      overdue: 0,
      scoredRecipients: 2,
      completionPercent: 100,
      averageBestPercent: 90.0,
    },
    attendance: {
      availability: 'AVAILABLE',
      opportunities: 4,
      present: 4,
      late: 0,
      absent: 0,
      excused: 0,
      unmarked: 0,
      attendancePercent: 100,
    },
    learning: {
      availability: 'AVAILABLE',
      startedRuns: 5,
      completedRuns: 5,
      scoredRuns: 5,
      totalScore: 45,
      maxScore: 50,
      accuracyPercent: 90.0,
    },
  },
  {
    student: { id: 'stu-2', displayName: 'Trần Thị Bình' },
    period: SAMPLE_OVERVIEW_SUMMARY.period,
    assignments: {
      availability: 'AVAILABLE',
      recipients: 2,
      completed: 1,
      overdue: 1,
      scoredRecipients: 1,
      completionPercent: 50,
      averageBestPercent: 75.0,
    },
    attendance: {
      availability: 'AVAILABLE',
      opportunities: 4,
      present: 2,
      late: 1,
      absent: 1,
      excused: 0,
      unmarked: 0,
      attendancePercent: 75.0,
    },
    learning: {
      availability: 'AVAILABLE',
      startedRuns: 3,
      completedRuns: 2,
      scoredRuns: 2,
      totalScore: 15,
      maxScore: 20,
      accuracyPercent: 75.0,
    },
  },
];

const SAMPLE_ASSIGNMENTS: ReportAssignmentItem[] = [
  {
    assignment: {
      id: 'asg-1',
      title: 'Bài tập Unit 1 Từ vựng Giao tiếp',
      status: 'PUBLISHED',
      dueAt: '2026-10-25T17:00:00.000Z',
      publishedAt: '2026-10-15T08:00:00.000Z',
    },
    period: SAMPLE_OVERVIEW_SUMMARY.period,
    availability: 'AVAILABLE',
    recipients: 2,
    completed: 2,
    overdue: 0,
    scoredRecipients: 2,
    completionPercent: 100,
    averageBestPercent: 90.0,
  },
];

const SAMPLE_ATTENDANCE: ReportAttendanceItem[] = [
  {
    session: {
      id: 'att-1',
      title: 'Buổi học từ vựng sáng thứ Hai',
      status: 'CLOSED',
      startsAt: '2026-10-19T08:00:00.000Z',
    },
    period: SAMPLE_OVERVIEW_SUMMARY.period,
    availability: 'AVAILABLE',
    opportunities: 2,
    present: 2,
    late: 0,
    absent: 0,
    excused: 0,
    unmarked: 0,
    attendancePercent: 100,
  },
];

const SAMPLE_LEARNING: ReportLearningItem[] = [
  {
    topic: { id: 'top-1', title: 'Daily Routines' },
    level: 'B1',
    activityType: 'AUDIO_TO_WORD',
    period: SAMPLE_OVERVIEW_SUMMARY.period,
    completedAttempts: 8,
    scoredAttempts: 8,
    totalScore: 72,
    maxScore: 80,
    accuracyPercent: 90.0,
  },
];

async function setupCommonRoutes(page: Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({ json: envelope(CEFR_LEVELS) }),
  );
  await page.route('**/api/v1/classrooms?*', (route) =>
    route.fulfill({ json: envelope(SAMPLE_CLASSROOMS) }),
  );
}

test.describe('Teacher Reports Journey (Mocked API)', () => {
  test('teacher views overview metrics, period filter, and navigates between tabs', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    // Mock overview summary
    await page.route('**/api/v1/teacher/reports/overview*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_OVERVIEW_SUMMARY) }),
    );

    // Mock classroom-specific summary
    await page.route('**/api/v1/classrooms/cls-1/reports/summary*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_OVERVIEW_SUMMARY) }),
    );

    // Mock students report
    await page.route('**/api/v1/classrooms/cls-1/reports/students?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_STUDENTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        },
      }),
    );

    // Mock student detail drilldown
    await page.route(
      '**/api/v1/classrooms/cls-1/reports/students/stu-1*',
      (route) => route.fulfill({ json: envelope(SAMPLE_STUDENTS[0]) }),
    );

    // Mock assignments report
    await page.route(
      '**/api/v1/classrooms/cls-1/reports/assignments?*',
      (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: SAMPLE_ASSIGNMENTS,
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        }),
    );

    // Mock attendance report
    await page.route(
      '**/api/v1/classrooms/cls-1/reports/attendance?*',
      (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: SAMPLE_ATTENDANCE,
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        }),
    );

    // Mock learning report
    await page.route('**/api/v1/classrooms/cls-1/reports/learning?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_LEARNING,
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      }),
    );

    // Navigate to reports overview
    await page.goto('/teacher/reports');

    // 1. Verify Header and Overview metrics
    await expect(
      page.getByRole('heading', { name: 'Báo cáo & Thống kê' }),
    ).toBeVisible();
    await expect(page.getByText('7', { exact: true })).toBeVisible(); // 7 learners
    await expect(
      page.getByText('Thuộc 2 lớp học đang phụ trách'),
    ).toBeVisible();
    await expect(page.getByText('71.4%')).toBeVisible(); // completionPercent
    await expect(page.getByText('92.6%')).toBeVisible(); // attendancePercent
    await expect(page.getByText('90%').first()).toBeVisible(); // accuracyPercent

    // Verify self-study banner
    await expect(
      page.getByText('Thông tin về hoạt động tự học (Self-Study):'),
    ).toBeVisible();

    // Verify CSV export notice
    await expect(
      page.getByText('Xuất CSV: Máy chủ chưa hỗ trợ (xem trực tiếp)'),
    ).toBeVisible();

    // 2. Select specific classroom: Lớp 10A1 Chuyên Anh
    const scopeSelect = page.locator('#classroom-report-select');
    await scopeSelect.selectOption('cls-1');

    // Verify tabs are displayed
    await expect(
      page.getByRole('tab', { name: 'Tổng quan lớp' }),
    ).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Học viên' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Bài tập' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Điểm danh' })).toBeVisible();
    await expect(
      page.getByRole('tab', { name: 'Hoạt động học tập' }),
    ).toBeVisible();

    // 3. Switch to Học viên tab
    await page.getByRole('tab', { name: 'Học viên' }).click();
    await expect(page.getByText('Nguyễn Văn An').first()).toBeVisible();
    await expect(page.getByText('Trần Thị Bình').first()).toBeVisible();

    // Click drill-down modal on Nguyễn Văn An
    const viewButtons = page.getByRole('button', { name: /Xem|Chi tiết/i });
    await viewButtons.first().click();

    // Verify Student Report Dialog opened
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByText(/Báo cáo tiến độ: Nguyễn Văn An/i),
    ).toBeVisible();
    await expect(page.getByText('Buổi áp dụng')).toBeVisible();

    // Close dialog with Escape
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // 4. Switch to Bài tập tab
    await page.getByRole('tab', { name: 'Bài tập' }).click();
    await expect(
      page.getByText('Bài tập Unit 1 Từ vựng Giao tiếp').first(),
    ).toBeVisible();
    await expect(page.getByText('Đang phát hành').first()).toBeVisible();

    // 5. Switch to Điểm danh tab
    await page.getByRole('tab', { name: 'Điểm danh' }).click();
    await expect(
      page.getByText('Buổi học từ vựng sáng thứ Hai').first(),
    ).toBeVisible();
    await expect(page.getByText('Đã đóng').first()).toBeVisible();

    // 6. Switch to Hoạt động học tập tab
    await page.getByRole('tab', { name: 'Hoạt động học tập' }).click();
    await expect(page.getByText('Daily Routines').first()).toBeVisible();
    await expect(page.getByText('Nghe chọn từ').first()).toBeVisible();

    // 7. Test Period preset button
    await page.getByRole('button', { name: '7 ngày qua' }).click();
    await expect(page.getByText(/Đang lọc:/)).toBeVisible();

    // Reset period
    await page.getByRole('button', { name: 'Đặt lại' }).click();
    await expect(page.getByText(/Đang lọc:/)).not.toBeVisible();
  });

  test('classroom detail page links to reports with classroomId parameter', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    // Mock classroom detail
    await page.route('**/api/v1/classrooms/cls-1', (route) =>
      route.fulfill({ json: envelope(SAMPLE_CLASSROOMS[0]) }),
    );
    await page.route('**/api/v1/classrooms/cls-1/members?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        },
      }),
    );
    await page.route(
      '**/api/v1/classrooms/cls-1/attendance-sessions?*',
      (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: [],
            meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
          },
        }),
    );
    await page.route('**/api/v1/classrooms/cls-1/reports/summary*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_OVERVIEW_SUMMARY) }),
    );

    await page.goto('/teacher/classrooms/cls-1');

    // Find and click "Xem báo cáo" button
    const reportsLink = page.getByRole('link', { name: 'Xem báo cáo' });
    await expect(reportsLink).toBeVisible();
    await reportsLink.click();

    await expect(page).toHaveURL(/.*\/teacher\/reports\?classroomId=cls-1/);
  });

  test('reports page displays 403 Forbidden message without blaming WEB_ORIGIN', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    await page.route('**/api/v1/teacher/reports/overview*', (route) =>
      route.fulfill({
        status: 403,
        json: {
          success: false,
          message: 'Forbidden resource',
          error: { code: 'FORBIDDEN', details: [] },
          requestId: 'test-req-403',
        },
      }),
    );

    await page.goto('/teacher/reports');

    await expect(page.getByText('Không thể tải dữ liệu báo cáo')).toBeVisible();
    await expect(
      page.getByText(
        'Tài khoản của bạn không có quyền truy cập báo cáo giáo viên.',
      ),
    ).toBeVisible();
    // Verify no mention of WEB_ORIGIN
    const content = await page.content();
    expect(content).not.toContain('WEB_ORIGIN');
  });

  test('responsive viewport checks at 375px, 768px, and 1280px without horizontal overflow', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    await page.route('**/api/v1/teacher/reports/overview*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_OVERVIEW_SUMMARY) }),
    );
    await page.route('**/api/v1/classrooms/cls-1/reports/summary*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_OVERVIEW_SUMMARY) }),
    );
    await page.route('**/api/v1/classrooms/cls-1/reports/students?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_STUDENTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        },
      }),
    );

    const viewports = [
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/teacher/reports?classroomId=cls-1&tab=students');

      await expect(
        page.getByRole('heading', { name: 'Báo cáo & Thống kê' }),
      ).toBeVisible();

      // Ensure no horizontal scrollbar on body
      const isOverflowing = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth;
      });
      expect(isOverflowing).toBe(false);
    }
  });
});

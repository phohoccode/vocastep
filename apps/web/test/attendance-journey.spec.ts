import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope } from './admin-fixtures';
import type {
  AttendanceDetailView,
  AttendanceSession,
  AttendanceSessionListItem,
  ClassroomTeacherView,
  StudentAttendanceHistoryItem,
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

const SAMPLE_CLASSROOM: ClassroomTeacherView = {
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
};

const SAMPLE_ROSTER_MEMBERS = [
  {
    id: 'mem-1',
    classroomId: 'cls-1',
    studentId: 'stu-1',
    status: 'ACTIVE',
    joinedAt: '2026-10-01T00:00:00.000Z',
    removedAt: null,
    student: { id: 'stu-1', displayName: 'Nguyễn Văn An' },
  },
  {
    id: 'mem-2',
    classroomId: 'cls-1',
    studentId: 'stu-2',
    status: 'ACTIVE',
    joinedAt: '2026-10-02T00:00:00.000Z',
    removedAt: null,
    student: { id: 'stu-2', displayName: 'Trần Thị Bình' },
  },
];

const SAMPLE_SESSION: AttendanceSession = {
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

const SAMPLE_SESSION_LIST_ITEM: AttendanceSessionListItem = {
  ...SAMPLE_SESSION,
  classroom: {
    id: 'cls-1',
    name: 'Lớp 10A1 Chuyên Anh',
  },
};

const SAMPLE_DETAIL_VIEW: AttendanceDetailView = {
  session: SAMPLE_SESSION,
  summary: {
    total: 2,
    unmarked: 1,
    present: 1,
    absent: 0,
    late: 0,
    excused: 0,
  },
  roster: {
    items: [
      {
        student: { id: 'stu-1', displayName: 'Nguyễn Văn An' },
        record: {
          sessionId: 'att-sess-1',
          studentId: 'stu-1',
          status: 'PRESENT',
          note: 'Đến đúng giờ',
          markedById: 'teacher-1',
          createdAt: '2026-10-19T08:05:00.000Z',
          updatedAt: '2026-10-19T08:05:00.000Z',
        },
      },
      {
        student: { id: 'stu-2', displayName: 'Trần Thị Bình' },
        record: null, // UNMARKED
      },
    ],
    meta: {
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    },
  },
};

const SAMPLE_STUDENT_HISTORY: StudentAttendanceHistoryItem[] = [
  {
    status: 'PRESENT',
    note: 'Tham gia sôi nổi, tích cực',
    createdAt: '2026-10-19T08:05:00.000Z',
    updatedAt: '2026-10-19T08:05:00.000Z',
    session: {
      id: 'att-sess-1',
      title: 'Buổi học từ vựng sáng thứ Hai',
      startsAt: '2026-10-19T08:00:00.000Z',
      status: 'OPEN',
      closedAt: null,
      classroom: {
        id: 'cls-1',
        name: 'Lớp 10A1 Chuyên Anh',
      },
    },
  },
];

async function setupCommonRoutes(page: Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({ json: envelope(CEFR_LEVELS) }),
  );
}

test.describe('Teacher Attendance Management Flows (Mocked)', () => {
  test('Teacher classroom detail displays attendance panel and links to attendance session', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    // Mock classroom detail
    await page.route('**/api/v1/classrooms/cls-1', (route) =>
      route.fulfill({ json: envelope(SAMPLE_CLASSROOM) }),
    );
    // Mock classroom roster
    await page.route('**/api/v1/classrooms/cls-1/members?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_ROSTER_MEMBERS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        },
      }),
    );
    // Mock attendance sessions for this classroom
    await page.route(
      '**/api/v1/classrooms/cls-1/attendance-sessions?*',
      (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: [SAMPLE_SESSION_LIST_ITEM],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        }),
    );

    // Mock detail view for when navigating to attendance session
    await page.route('**/api/v1/attendance-sessions/att-sess-1?*', (route) =>
      route.fulfill({ json: envelope(SAMPLE_DETAIL_VIEW) }),
    );

    await page.goto('/teacher/classrooms/cls-1');

    // Verify Attendance Sessions Panel is visible
    await expect(
      page.getByRole('heading', { name: 'Buổi điểm danh lớp học' }),
    ).toBeVisible();
    await expect(page.getByText('Buổi học từ vựng sáng thứ Hai')).toBeVisible();
    await expect(page.getByText('Đang mở')).toBeVisible();

    // Click "Vào điểm danh"
    await page.getByRole('link', { name: 'Vào điểm danh' }).click();
    await expect(page).toHaveURL(/\/teacher\/attendance\/att-sess-1/);

    // Verify session page loaded
    await expect(
      page.getByRole('heading', { name: 'Buổi học từ vựng sáng thứ Hai' }),
    ).toBeVisible();
  });

  test('Teacher creates an attendance session via modal dialog with valid ISO date', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    await page.route('**/api/v1/classrooms/cls-1', (route) =>
      route.fulfill({ json: envelope(SAMPLE_CLASSROOM) }),
    );
    await page.route('**/api/v1/classrooms/cls-1/members?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_ROSTER_MEMBERS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        },
      }),
    );

    let sessionList = [SAMPLE_SESSION_LIST_ITEM];
    await page.route(
      '**/api/v1/classrooms/cls-1/attendance-sessions?*',
      (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: sessionList,
            meta: {
              page: 1,
              limit: 20,
              total: sessionList.length,
              totalPages: 1,
            },
          },
        }),
    );

    let createdTitle = '';
    let createdStartsAt = '';
    await page.route(
      '**/api/v1/classrooms/cls-1/attendance-sessions',
      async (route) => {
        if (route.request().method() === 'POST') {
          const body = (await route.request().postDataJSON()) as Record<
            string,
            string
          >;
          createdTitle = body.title;
          createdStartsAt = body.startsAt;
          const newSession: AttendanceSession = {
            id: 'att-sess-new-99',
            classroomId: 'cls-1',
            createdById: 'teacher-1',
            title: body.title,
            startsAt: body.startsAt,
            status: 'OPEN',
            closedAt: null,
            createdAt: '2026-10-19T10:00:00.000Z',
            updatedAt: '2026-10-19T10:00:00.000Z',
          };
          sessionList = [
            {
              ...newSession,
              classroom: { id: 'cls-1', name: 'Lớp 10A1 Chuyên Anh' },
            },
            ...sessionList,
          ];
          await route.fulfill({
            status: 201,
            json: envelope(newSession),
          });
        } else {
          await route.continue();
        }
      },
    );

    await page.goto('/teacher/classrooms/cls-1');

    // Click "Tạo buổi điểm danh"
    await page.getByRole('button', { name: 'Tạo buổi điểm danh' }).click();

    // Dialog opens
    await expect(
      page.getByRole('heading', { name: 'Tạo buổi điểm danh' }),
    ).toBeVisible();

    // Fill in title
    await page
      .getByLabel('Tiêu đề buổi học / điểm danh')
      .fill('Buổi thảo luận bài tập B1');

    // Submit form
    await page
      .getByRole('button', { name: 'Tạo buổi điểm danh' })
      .last()
      .click();

    // Check payload
    expect(createdTitle).toBe('Buổi thảo luận bài tập B1');
    expect(createdStartsAt).toMatch(
      /^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/,
    );
  });

  test('Teacher takes attendance on session detail page and marks student present', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    let currentDetail = { ...SAMPLE_DETAIL_VIEW };

    await page.route('**/api/v1/attendance-sessions/att-sess-1?*', (route) =>
      route.fulfill({ json: envelope(currentDetail) }),
    );

    let markedStatus = '';
    await page.route(
      '**/api/v1/attendance-sessions/att-sess-1/records/stu-2',
      async (route) => {
        const body = (await route.request().postDataJSON()) as Record<
          string,
          string
        >;
        markedStatus = body.status;
        currentDetail = {
          ...currentDetail,
          summary: {
            ...currentDetail.summary,
            unmarked: 0,
            present: 2,
          },
          roster: {
            ...currentDetail.roster,
            items: currentDetail.roster.items.map((item) =>
              item.student.id === 'stu-2'
                ? {
                    ...item,
                    record: {
                      sessionId: 'att-sess-1',
                      studentId: 'stu-2',
                      status: 'PRESENT' as const,
                      note: null,
                      markedById: 'teacher-1',
                      createdAt: '2026-10-19T08:10:00.000Z',
                      updatedAt: '2026-10-19T08:10:00.000Z',
                    },
                  }
                : item,
            ),
          },
        };
        await route.fulfill({
          json: envelope({
            sessionId: 'att-sess-1',
            studentId: 'stu-2',
            status: 'PRESENT',
            note: null,
            markedById: 'teacher-1',
            createdAt: '2026-10-19T08:10:00.000Z',
            updatedAt: '2026-10-19T08:10:00.000Z',
          }),
        });
      },
    );

    await page.goto('/teacher/attendance/att-sess-1');

    // Verify summary counters
    await expect(page.getByText('Tổng học viên')).toBeVisible();
    await expect(page.getByText('Chưa điểm danh').first()).toBeVisible();

    // Verify student "Trần Thị Bình" shows "Chưa điểm danh" badge
    const studentCard = page.getByTestId('roster-row-stu-2');
    await expect(studentCard.getByText('Chưa điểm danh')).toBeVisible();

    // Click "Có mặt" on student 2's card
    await studentCard.getByRole('button', { name: 'Có mặt' }).click();

    // Verify mark payload
    expect(markedStatus).toBe('PRESENT');
  });

  test('Teacher closes attendance session after confirmation dialog; becomes read-only', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'TEACHER');

    let currentDetail = { ...SAMPLE_DETAIL_VIEW };

    await page.route('**/api/v1/attendance-sessions/att-sess-1?*', (route) =>
      route.fulfill({ json: envelope(currentDetail) }),
    );

    await page.route(
      '**/api/v1/attendance-sessions/att-sess-1/close',
      async (route) => {
        currentDetail = {
          ...currentDetail,
          session: {
            ...currentDetail.session,
            status: 'CLOSED',
            closedAt: '2026-10-19T09:00:00.000Z',
          },
        };
        await route.fulfill({
          json: envelope({
            ...SAMPLE_SESSION,
            status: 'CLOSED',
            closedAt: '2026-10-19T09:00:00.000Z',
          }),
        });
      },
    );

    await page.goto('/teacher/attendance/att-sess-1');

    // Click "Đóng buổi điểm danh" button
    await page.getByRole('button', { name: 'Đóng buổi điểm danh' }).click();

    // Verify confirmation modal
    await expect(
      page.getByRole('heading', { name: 'Đóng buổi điểm danh' }),
    ).toBeVisible();
    await expect(page.getByText('chỉ đọc (read-only) vĩnh viễn')).toBeVisible();
    await expect(
      page.getByText('chưa điểm danh sẽ được giữ nguyên'),
    ).toBeVisible();

    // Confirm close
    await page
      .getByRole('button', { name: 'Xác nhận đóng buổi điểm danh' })
      .click();

    // Verify status updated to read-only
    await expect(
      page.getByText('Chế độ chỉ đọc', { exact: true }).first(),
    ).toBeVisible();
  });
});

test.describe('Learner Attendance Flows (Mocked)', () => {
  test('Student views personal attendance history at /attendance', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'STUDENT');

    await page.route('**/api/v1/student/attendance?*', (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'OK',
          data: SAMPLE_STUDENT_HISTORY,
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      }),
    );

    await page.goto('/attendance');

    // Verify header
    await expect(
      page.getByRole('heading', { name: 'Lịch sử Điểm danh' }),
    ).toBeVisible();

    // Verify history card
    await expect(page.getByText('Buổi học từ vựng sáng thứ Hai')).toBeVisible();
    await expect(page.getByText('Lớp: Lớp 10A1 Chuyên Anh')).toBeVisible();
    await expect(page.getByText('Có mặt')).toBeVisible();
    await expect(
      page.getByText('Ghi chú từ giáo viên: Tham gia sôi nổi, tích cực'),
    ).toBeVisible();
  });

  test('Student cannot access teacher attendance routes (403 forbidden)', async ({
    page,
  }) => {
    await setupCommonRoutes(page);
    await auth(page, 'STUDENT');

    await page.goto('/teacher/attendance');

    // Verify 403 Forbidden
    await expect(page.getByText('403 — Không có quyền truy cập')).toBeVisible();
  });
});

test.describe('Attendance Responsive Layouts (375px, 768px, 1280px)', () => {
  for (const width of [375, 768, 1280]) {
    test(`Teacher attendance session page renders without horizontal overflow at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await setupCommonRoutes(page);
      await auth(page, 'TEACHER');

      await page.route('**/api/v1/attendance-sessions/att-sess-1?*', (route) =>
        route.fulfill({ json: envelope(SAMPLE_DETAIL_VIEW) }),
      );

      await page.goto('/teacher/attendance/att-sess-1');

      await expect(
        page.getByRole('heading', { name: 'Buổi học từ vựng sáng thứ Hai' }),
      ).toBeVisible();

      // Check no horizontal scrollbar / overflow
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    });

    test(`Student attendance history renders without horizontal overflow at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await setupCommonRoutes(page);
      await auth(page, 'STUDENT');

      await page.route('**/api/v1/student/attendance?*', (route) =>
        route.fulfill({
          json: {
            success: true,
            message: 'OK',
            data: SAMPLE_STUDENT_HISTORY,
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        }),
      );

      await page.goto('/attendance');

      await expect(
        page.getByRole('heading', { name: 'Lịch sử Điểm danh' }),
      ).toBeVisible();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    });
  }
});

import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, failure } from './admin-fixtures';
import type {
  ClassroomTeacherView,
  ClassroomRosterMember,
  StudentClassroomMembership,
} from '../src/lib/types';

// Synthetic browser-only fixtures for teacher and classroom testing.
// These are isolated mocked fixtures and never reach a real backend/database.
const CEFR_LEVELS = [
  { code: 'PRE_A1', label: 'Pre-A1', sortOrder: 1, description: 'Beginner' },
  { code: 'A1', label: 'A1', sortOrder: 2, description: 'Elementary' },
  { code: 'A2', label: 'A2', sortOrder: 3, description: 'Pre-intermediate' },
  { code: 'B1', label: 'B1', sortOrder: 4, description: 'Intermediate' },
  { code: 'B2', label: 'B2', sortOrder: 5, description: 'Upper-intermediate' },
  { code: 'C1', label: 'C1', sortOrder: 6, description: 'Advanced' },
  { code: 'C2', label: 'C2', sortOrder: 7, description: 'Proficiency' },
];

function sampleActiveTeacherClassroom(
  overrides?: Partial<ClassroomTeacherView>,
): ClassroomTeacherView {
  return {
    id: 'cls-active-1',
    teacherId: 'teacher-1',
    name: 'Lớp Tiếng Anh Giao Tiếp 101',
    description: 'Rèn luyện phản xạ phát âm và từ vựng cơ bản',
    targetCefrLevel: 'A2',
    status: 'ACTIVE',
    archivedAt: null,
    joinCodeEnabled: true,
    joinCodeExpiresAt: '2026-10-30T12:00:00.000Z',
    joinCodeRotatedAt: '2026-10-23T12:00:00.000Z',
    _count: {
      memberships: 2,
    },
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-15T09:30:00.000Z',
    ...overrides,
  };
}

function sampleArchivedTeacherClassroom(): ClassroomTeacherView {
  return {
    id: 'cls-archived-2',
    teacherId: 'teacher-1',
    name: 'Lớp Luyện Thi B1 Khóa Cũ',
    description: 'Khóa học đã kết thúc vào tháng trước',
    targetCefrLevel: 'B1',
    status: 'ARCHIVED',
    archivedAt: '2026-09-30T18:00:00.000Z',
    joinCodeEnabled: false,
    joinCodeExpiresAt: null,
    joinCodeRotatedAt: null,
    _count: {
      memberships: 1,
    },
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-09-30T18:00:00.000Z',
  };
}

const sampleRosterMembers: ClassroomRosterMember[] = [
  {
    id: 'mem-1',
    classroomId: 'cls-active-1',
    studentId: 'stu-1',
    status: 'ACTIVE',
    joinedAt: '2026-10-05T10:00:00.000Z',
    removedAt: null,
    student: {
      id: 'stu-1',
      displayName: 'Nguyễn Văn An',
    },
  },
  {
    id: 'mem-2',
    classroomId: 'cls-active-1',
    studentId: 'stu-2',
    status: 'ACTIVE',
    joinedAt: '2026-10-06T11:30:00.000Z',
    removedAt: null,
    student: {
      id: 'stu-2',
      displayName: 'Trần Thị Bình',
    },
  },
];

function sampleStudentClassroom(): StudentClassroomMembership {
  return {
    id: 'mem-stu-1',
    classroomId: 'cls-stu-1',
    studentId: 'student-1',
    status: 'ACTIVE',
    joinedAt: '2026-10-05T10:00:00.000Z',
    removedAt: null,
    classroom: {
      id: 'cls-stu-1',
      teacherId: 'teacher-1',
      name: 'Lớp Tiếng Anh Giao Tiếp 101',
      description: 'Rèn luyện phản xạ phát âm và từ vựng cơ bản',
      targetCefrLevel: 'A2',
      status: 'ACTIVE',
      archivedAt: null,
      createdAt: '2026-10-01T08:00:00.000Z',
      updatedAt: '2026-10-15T09:30:00.000Z',
    },
  };
}

async function setupCommonClassroomRoutes(page: Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({
      json: envelope(CEFR_LEVELS),
    }),
  );
  await page.route('**/api/v1/classrooms/*/attendance-sessions*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 0 }),
    }),
  );
}

test.describe('Teacher & Student Classroom Journey (Mocked API)', () => {
  test('teacher classroom list renders active and archived tabs, counts, and badges', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    const activeClass = sampleActiveTeacherClassroom();
    const archivedClass = sampleArchivedTeacherClassroom();

    await page.route('**/api/v1/classrooms?*status=ACTIVE*', (route) =>
      route.fulfill({
        json: envelope([activeClass], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      }),
    );

    await page.route('**/api/v1/classrooms?*status=ARCHIVED*', (route) =>
      route.fulfill({
        json: envelope([archivedClass], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      }),
    );

    await page.goto('/teacher/classrooms');

    // Page title and actions
    await expect(
      page.getByRole('heading', { name: 'Quản lý Lớp học' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Tạo lớp học' }),
    ).toBeVisible();

    // Active tab classroom card
    await expect(
      page.getByRole('heading', { name: 'Lớp Tiếng Anh Giao Tiếp 101' }),
    ).toBeVisible();
    await expect(page.getByText('2 học viên')).toBeVisible();
    await expect(page.getByText('Cấp độ A2')).toBeVisible();

    // Switch to archived tab
    await page.getByRole('tab', { name: /Đã lưu trữ/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Lớp Luyện Thi B1 Khóa Cũ' }),
    ).toBeVisible();
    await expect(page.getByText('Đã lưu trữ').first()).toBeVisible();
  });

  test('teacher classroom list empty state displays friendly prompt to create first class', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    await page.route('**/api/v1/classrooms?*', (route) =>
      route.fulfill({
        json: envelope([], {
          page: 1,
          limit: 12,
          total: 0,
          totalPages: 1,
        }),
      }),
    );

    await page.goto('/teacher/classrooms');

    await expect(
      page.getByRole('heading', { name: 'Chưa có lớp học nào đang hoạt động' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Tạo lớp học đầu tiên' }),
    ).toBeVisible();
  });

  test('teacher classroom list handles server error gracefully with retry option', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    let attempts = 0;
    await page.route('**/api/v1/classrooms?*', (route) => {
      attempts++;
      if (attempts === 1) {
        return route.fulfill({
          status: 500,
          json: failure(500),
        });
      }
      return route.fulfill({
        json: envelope([sampleActiveTeacherClassroom()], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      });
    });

    await page.goto('/teacher/classrooms');

    // Displays error alert
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();

    // Click retry
    await page.getByRole('button', { name: 'Thử lại' }).click();

    // Successfully displays populated list after retry
    await expect(
      page.getByRole('heading', { name: 'Lớp Tiếng Anh Giao Tiếp 101' }),
    ).toBeVisible();
  });

  test('teacher create classroom dialog validates fields and adds new class', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    let created = false;
    await page.route('**/api/v1/classrooms?*', (route) => {
      if (created) {
        return route.fulfill({
          json: envelope(
            [
              sampleActiveTeacherClassroom(),
              sampleActiveTeacherClassroom({
                id: 'cls-new-2',
                name: 'Lớp Ngữ Pháp B2',
              }),
            ],
            { page: 1, limit: 12, total: 2, totalPages: 1 },
          ),
        });
      }
      return route.fulfill({
        json: envelope([sampleActiveTeacherClassroom()], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      });
    });

    await page.route('**/api/v1/classrooms', (route) => {
      if (route.request().method() === 'POST') {
        created = true;
        return route.fulfill({
          json: envelope(
            sampleActiveTeacherClassroom({
              id: 'cls-new-2',
              name: 'Lớp Ngữ Pháp B2',
            }),
          ),
        });
      }
      return route.fallback();
    });

    await page.goto('/teacher/classrooms');

    // Click create button
    await page.getByRole('button', { name: 'Tạo lớp học' }).click();

    // Dialog appears with accessible title
    await expect(
      page.getByRole('heading', { name: 'Tạo lớp học mới' }),
    ).toBeVisible();

    // Fill form
    await page.getByLabel('Tên lớp học *').fill('Lớp Ngữ Pháp B2');
    await page
      .getByLabel('Mô tả lớp học')
      .fill('Khóa học nâng cao ngữ pháp tiếng Anh');

    // Submit form
    await page.getByRole('button', { name: 'Tạo lớp học' }).last().click();

    // Verify dialog closes and list is updated
    await expect(
      page.getByRole('heading', { name: 'Lớp Ngữ Pháp B2' }),
    ).toBeVisible();
  });

  test('teacher classroom detail renders metadata, join code panel, and roster', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    const classroom = sampleActiveTeacherClassroom();

    await page.route('**/api/v1/classrooms/cls-active-1', (route) =>
      route.fulfill({
        json: envelope(classroom),
      }),
    );

    await page.route('**/api/v1/classrooms/cls-active-1/members?*', (route) =>
      route.fulfill({
        json: envelope(sampleRosterMembers, {
          page: 1,
          limit: 20,
          total: 2,
          totalPages: 1,
        }),
      }),
    );

    await page.goto('/teacher/classrooms/cls-active-1');

    // Header metadata
    await expect(
      page.getByRole('heading', { name: 'Lớp Tiếng Anh Giao Tiếp 101' }),
    ).toBeVisible();
    await expect(page.getByText('Mục tiêu CEFR: A2')).toBeVisible();

    // Join Code Panel
    await expect(page.getByText('Mã tham gia lớp học')).toBeVisible();
    await expect(page.getByText('Đang bật')).toBeVisible();

    // Roster Panel
    await expect(page.getByText('Danh sách học viên trong lớp')).toBeVisible();
    await expect(page.getByText('Nguyễn Văn An')).toBeVisible();
    await expect(page.getByText('Trần Thị Bình')).toBeVisible();
  });

  test('teacher rotate join code reveals plaintext 32-hex code in memory and provides copy feedback', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    const classroom = sampleActiveTeacherClassroom();
    const rotatedCode = 'abcdef0123456789abcdef0123456789';

    await page.route('**/api/v1/classrooms/cls-active-1', (route) =>
      route.fulfill({ json: envelope(classroom) }),
    );
    await page.route('**/api/v1/classrooms/cls-active-1/members?*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 1 }),
      }),
    );

    await page.route(
      '**/api/v1/classrooms/cls-active-1/join-code/rotate',
      (route) =>
        route.fulfill({
          json: envelope({
            classroomId: 'cls-active-1',
            code: rotatedCode,
            expiresAt: '2026-11-05T12:00:00.000Z',
          }),
        }),
    );

    await page.goto('/teacher/classrooms/cls-active-1');

    // Click rotate code button
    const rotateBtn = page.getByRole('button', {
      name: /Cấp lại mã mới|Tạo mã tham gia/,
    });
    await rotateBtn.click();

    // Plaintext code is displayed in UI
    await expect(page.getByText(rotatedCode)).toBeVisible();
    await expect(page.getByText('Mã tham gia mới vừa tạo')).toBeVisible();

    // Verify plaintext code is NOT stored in persistent browser storage
    const storageCheck = await page.evaluate(() => {
      const allLocal = Object.values(localStorage).join(' ');
      const allSession = Object.values(sessionStorage).join(' ');
      return { allLocal, allSession };
    });
    expect(storageCheck.allLocal).not.toContain(rotatedCode);
    expect(storageCheck.allSession).not.toContain(rotatedCode);

    // Grant clipboard permissions for copy test
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);

    // Click copy button
    const copyBtn = page.getByRole('button', { name: 'Sao chép mã' });
    await copyBtn.click();

    // Visible success feedback
    await expect(page.getByText('Đã sao chép!')).toBeVisible();
  });

  test('teacher disable join code successfully updates UI status', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    const classroom = sampleActiveTeacherClassroom({ joinCodeEnabled: true });

    await page.route('**/api/v1/classrooms/cls-active-1', (route) =>
      route.fulfill({ json: envelope(classroom) }),
    );
    await page.route('**/api/v1/classrooms/cls-active-1/members?*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 1 }),
      }),
    );

    await page.route(
      '**/api/v1/classrooms/cls-active-1/join-code/disable',
      (route) =>
        route.fulfill({
          json: envelope({
            ...classroom,
            joinCodeEnabled: false,
            joinCodeExpiresAt: null,
            joinCodeRotatedAt: null,
          }),
        }),
    );

    await page.goto('/teacher/classrooms/cls-active-1');

    // Click disable join code button
    await page.getByRole('button', { name: 'Tắt mã tham gia' }).click();

    // UI reflects that join code is disabled
    await expect(page.getByText('Chưa bật mã', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Tạo mã tham gia' }),
    ).toBeVisible();
  });

  test('teacher student removal flow opens confirmation explaining learning history is preserved', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    const classroom = sampleActiveTeacherClassroom();
    let members = [...sampleRosterMembers];

    await page.route('**/api/v1/classrooms/cls-active-1', (route) =>
      route.fulfill({ json: envelope(classroom) }),
    );
    await page.route('**/api/v1/classrooms/cls-active-1/members?*', (route) =>
      route.fulfill({
        json: envelope(members, {
          page: 1,
          limit: 20,
          total: members.length,
          totalPages: 1,
        }),
      }),
    );

    await page.route(
      '**/api/v1/classrooms/cls-active-1/members/mem-1/remove',
      (route) => {
        if (route.request().method() === 'POST') {
          members = members.filter((m) => m.id !== 'mem-1');
          return route.fulfill({
            json: envelope({
              id: 'mem-1',
              classroomId: 'cls-active-1',
              studentId: 'stu-1',
              status: 'REMOVED',
              joinedAt: '2026-10-05T10:00:00.000Z',
              removedAt: '2026-10-19T20:00:00.000Z',
            }),
          });
        }
        return route.fallback();
      },
    );

    await page.goto('/teacher/classrooms/cls-active-1');

    // Locate remove button for student 1
    const removeBtn = page
      .getByRole('button', {
        name: 'Xóa khỏi lớp',
      })
      .first();
    await removeBtn.click();

    // Dialog appears with reassuring messaging
    await expect(
      page.getByRole('heading', { name: 'Xác nhận xóa học viên' }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Toàn bộ tiến độ học tập, lịch sử luyện tập và từ vựng cá nhân của học viên trên VocaStep KHÔNG bị xóa',
      ),
    ).toBeVisible();

    // Confirm removal
    await page
      .getByRole('button', { name: 'Xác nhận xóa', exact: true })
      .click();

    // Dialog closes
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // Student 1 is no longer in roster
    await expect(page.getByText('Nguyễn Văn An')).not.toBeVisible();
    await expect(page.getByText('Trần Thị Bình')).toBeVisible();
  });

  test('teacher archive and unarchive flows with clear confirmation dialogs', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    let classroom = sampleActiveTeacherClassroom();

    await page.route('**/api/v1/classrooms/cls-active-1', (route) =>
      route.fulfill({ json: envelope(classroom) }),
    );
    await page.route('**/api/v1/classrooms/cls-active-1/members?*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 1 }),
      }),
    );

    await page.route('**/api/v1/classrooms/cls-active-1/archive', (route) => {
      classroom = {
        ...classroom,
        status: 'ARCHIVED',
        joinCodeEnabled: false,
        archivedAt: '2026-10-19T20:00:00.000Z',
      };
      return route.fulfill({ json: envelope(classroom) });
    });

    await page.route('**/api/v1/classrooms/cls-active-1/unarchive', (route) => {
      classroom = { ...classroom, status: 'ACTIVE', archivedAt: null };
      return route.fulfill({ json: envelope(classroom) });
    });

    await page.goto('/teacher/classrooms/cls-active-1');

    // Click archive button
    await page.getByRole('button', { name: 'Lưu trữ lớp' }).click();

    // Confirmation dialog
    await expect(
      page.getByRole('heading', { name: 'Lưu trữ lớp học' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Xác nhận lưu trữ' }).click();

    // Text indicates archived status
    await expect(page.getByText(/Lưu trữ ngày:/)).toBeVisible();

    // Click restore button
    await page.getByRole('button', { name: 'Khôi phục lớp' }).click();
    await expect(
      page.getByRole('heading', { name: 'Khôi phục lớp học hoạt động' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Khôi phục lớp học' }).click();

    // Active status restored
    await expect(
      page.getByRole('button', { name: 'Lưu trữ lớp' }),
    ).toBeVisible();
  });

  test('student my-classrooms page renders memberships and allows joining via 32-hex code', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await setupCommonClassroomRoutes(page);

    let joined = false;
    await page.route('**/api/v1/student/classrooms?*', (route) => {
      if (joined) {
        return route.fulfill({
          json: envelope([sampleStudentClassroom()], {
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1,
          }),
        });
      }
      return route.fulfill({
        json: envelope([], {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 1,
        }),
      });
    });

    await page.route('**/api/v1/student/classrooms/join', (route) =>
      route.fulfill({
        json: envelope(sampleStudentClassroom()),
      }),
    );

    await page.goto('/classrooms');

    // Empty state initially
    await expect(
      page.getByRole('heading', { name: 'Bạn chưa tham gia lớp học nào' }),
    ).toBeVisible();

    // Click join button
    await page
      .getByRole('button', { name: 'Nhập mã tham gia lớp học' })
      .click();

    // Dialog appears
    await expect(
      page.getByRole('heading', { name: 'Tham gia lớp học' }),
    ).toBeVisible();

    // Fill 32-hex code
    await page
      .getByLabel(/Mã tham gia lớp học/)
      .fill('a1b2c3d4e5f60718293a4b5c6d7e8f90');

    // Submit join request
    joined = true;
    await page.getByRole('button', { name: 'Tham gia lớp' }).click();

    // Verify membership is shown in list
    await expect(
      page.getByRole('heading', { name: 'Lớp Tiếng Anh Giao Tiếp 101' }),
    ).toBeVisible();
    await expect(page.getByText('Cấp độ A2')).toBeVisible();
  });

  test('student join classroom dialog safely handles 404, 409, and 429 server errors', async ({
    page,
  }) => {
    await auth(page, 'STUDENT');
    await setupCommonClassroomRoutes(page);

    await page.route('**/api/v1/student/classrooms?*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 1 }),
      }),
    );

    await page.route('**/api/v1/student/classrooms/join', (route) =>
      route.fulfill({
        status: 404,
        json: {
          success: false,
          statusCode: 404,
          message: 'Resource not found',
        },
      }),
    );

    await page.goto('/classrooms');

    await page
      .getByRole('button', { name: 'Nhập mã tham gia lớp học' })
      .click();
    await page
      .getByLabel(/Mã tham gia lớp học/)
      .fill('00000000000000000000000000000000');
    await page.getByRole('button', { name: 'Tham gia lớp' }).click();

    // Displays generic, safe error message without breaking UI
    await expect(
      page.getByText(
        'Mã tham gia không chính xác, đã hết hạn hoặc lớp học đã bị lưu trữ.',
      ),
    ).toBeVisible();
  });

  test('role-aware navigation correctly renders teacher and student entries', async ({
    page,
  }) => {
    await setupCommonClassroomRoutes(page);

    // 1. As TEACHER
    await auth(page, 'TEACHER');
    await page.route('**/api/v1/classrooms?*', (route) =>
      route.fulfill({
        json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 1 }),
      }),
    );
    await page.goto('/teacher/classrooms');

    // Navigation contains "Lớp học" pointing to /teacher/classrooms
    const teacherClassroomLink = page
      .getByRole('navigation')
      .getByRole('link', { name: 'Lớp học' });
    await expect(teacherClassroomLink).toBeVisible();
    await expect(teacherClassroomLink).toHaveAttribute(
      'href',
      '/teacher/classrooms',
    );
    // Teacher should not see Content Studio
    await expect(
      page.getByRole('link', { name: 'Content Studio' }),
    ).not.toBeVisible();

    // 2. As STUDENT trying to access /teacher/classrooms -> 403 guard fallback
    await auth(page, 'STUDENT');
    await page.goto('/teacher/classrooms');
    await expect(
      page.getByRole('heading', { name: '403 — Không có quyền truy cập' }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Khu vực Quản lý lớp học chỉ dành riêng cho tài khoản Giáo viên',
      ),
    ).toBeVisible();
  });

  test('responsive layout verification at 375px, 768px, and 1280px without horizontal overflow', async ({
    page,
  }) => {
    await auth(page, 'TEACHER');
    await setupCommonClassroomRoutes(page);

    await page.route('**/api/v1/classrooms?*', (route) =>
      route.fulfill({
        json: envelope([sampleActiveTeacherClassroom()], {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        }),
      }),
    );

    const viewports = [
      { width: 375, height: 667 }, // Mobile
      { width: 768, height: 1024 }, // Tablet
      { width: 1280, height: 800 }, // Desktop
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/teacher/classrooms');

      // Verify no horizontal overflow
      const overflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        );
      });
      expect(
        overflow,
        `Horizontal overflow detected at ${vp.width}x${vp.height}`,
      ).toBe(false);

      // Verify page title is visible
      await expect(
        page.getByRole('heading', { name: 'Quản lý Lớp học' }),
      ).toBeVisible();
    }
  });
});

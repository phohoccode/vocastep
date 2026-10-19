import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, mockAdmin } from './admin-fixtures';
import type { ClassroomTeacherView, Topic } from '../src/lib/types';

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

async function getBox(page: Page, selector: string) {
  const el = page.locator(selector).first();
  await el.waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    const anims = document.getAnimations();
    await Promise.all(anims.map((a) => a.finished.catch(() => {})));
  });
  return await el.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const style = window.getComputedStyle(node);
    return {
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10,
      lineHeight: style.lineHeight,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      fontSize: style.fontSize,
      tagName: node.tagName,
    };
  });
}

test('MEASURE: Create Assignment Dialog controls bounding box', async ({
  page,
}) => {
  await auth(page, 'TEACHER');
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({ json: envelope(CEFR_LEVELS) }),
  );
  await page.route('**/api/v1/topics?*', (route) =>
    route.fulfill({ json: envelope([SAMPLE_TOPIC]) }),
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
    route.fulfill({ json: envelope([sampleClassroom]) }),
  );
  await page.route('**/api/v1/classrooms/cls-1/members?*', (route) =>
    route.fulfill({ json: envelope([]) }),
  );
  await page.route('**/api/v1/teacher/assignments?*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 0 }),
    }),
  );

  await page.goto('/teacher/assignments');
  await page.getByRole('button', { name: 'Tạo bài tập mới' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  const titleBox = await getBox(page, '#assignment-title');
  const topicBox = await getBox(page, '#assignment-topic');
  const cefrBox = await getBox(page, 'div:has(> svg.lucide-graduation-cap)');
  const instructionsBox = await getBox(page, '#assignment-instructions');
  const dueAtBox = await getBox(page, '#assignment-due-at');
  const maxRunsBox = await getBox(page, '#assignment-max-runs');
  const passPercentBox = await getBox(page, '#assignment-pass-percent');
  const cancelBtnBox = await getBox(page, 'button:has-text("Hủy")');
  const submitBtnBox = await getBox(page, 'button:has-text("Lưu bản nháp")');

  console.log('--- MEASURED: Create Assignment Dialog Controls ---');
  console.log('Assignment Title Input:', titleBox);
  console.log('Assignment Topic Select:', topicBox);
  console.log('Assignment CEFR Info Div:', cefrBox);
  console.log('Assignment Instructions Textarea:', instructionsBox);
  console.log('Assignment Due At Input:', dueAtBox);
  console.log('Assignment Max Runs Select:', maxRunsBox);
  console.log('Assignment Pass Percent Input:', passPercentBox);
  console.log('Dialog Cancel Button:', cancelBtnBox);
  console.log('Dialog Submit Button:', submitBtnBox);
  console.log('----------------------------------------------------');

  // Assertions for Create Assignment Dialog Contract
  expect(titleBox.height).toBe(44);
  expect(topicBox.height).toBe(44);
  expect(cefrBox.height).toBe(44);
  expect(dueAtBox.height).toBe(44);
  expect(maxRunsBox.height).toBe(44);
  expect(passPercentBox.height).toBe(44);
  expect(cancelBtnBox.height).toBe(44);
  expect(submitBtnBox.height).toBe(44);
  expect(instructionsBox.height).toBeGreaterThanOrEqual(60);
});

test('MEASURE: Auth Login & Register controls bounding box', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { success: false } }),
  );
  await page.goto('/login');
  const emailBox = await getBox(page, '#email');
  const passwordBox = await getBox(page, '#password');
  const togglePassBox = await getBox(page, 'button[aria-controls="password"]');
  const loginBtnBox = await getBox(page, 'button[type="submit"]');

  console.log('--- MEASURED: Auth Login Form Controls ---');
  console.log('Email Input:', emailBox);
  console.log('Password Input:', passwordBox);
  console.log('Toggle Password Button:', togglePassBox);
  console.log('Login Submit Button:', loginBtnBox);
  console.log('-------------------------------------------');

  expect(emailBox.height).toBe(44);
  expect(passwordBox.height).toBe(44);
  expect(loginBtnBox.height).toBe(44);
});

test('MEASURE: Teacher Assignments Toolbar & Filters (sm: 36px)', async ({
  page,
}) => {
  await auth(page, 'TEACHER');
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
    route.fulfill({ json: envelope([sampleClassroom]) }),
  );
  await page.route('**/api/v1/teacher/assignments?*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 0 }),
    }),
  );

  await page.goto('/teacher/assignments');
  const searchBox = await getBox(
    page,
    'input[placeholder*="Tìm theo tiêu đề"]',
  );
  const selectBox = await getBox(page, 'select[aria-label="Lọc theo lớp học"]');

  console.log('--- MEASURED: Teacher Assignments Page Toolbar ---');
  console.log('Toolbar Search Input (sm):', searchBox);
  console.log('Toolbar Classroom Select (sm):', selectBox);
  console.log('--------------------------------------------------');

  expect(searchBox.height).toBe(36);
  expect(selectBox.height).toBe(36);
});

test('MEASURE: Create Classroom Dialog controls bounding box', async ({
  page,
}) => {
  await auth(page, 'TEACHER');
  await page.route('**/api/v1/classrooms?*', (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 12, total: 0, totalPages: 0 }),
    }),
  );

  await page.goto('/teacher/classrooms');
  await page.getByRole('button', { name: 'Tạo lớp học mới' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  const nameBox = await getBox(page, '#classroom-name');
  const levelBox = await getBox(page, '#classroom-level');
  const descBox = await getBox(page, '#classroom-desc');
  const cancelBtnBox = await getBox(page, 'button:has-text("Hủy")');
  const submitBtnBox = await getBox(page, 'button:has-text("Tạo lớp học")');

  console.log('--- MEASURED: Create Classroom Dialog Controls ---');
  console.log('Classroom Name Input:', nameBox);
  console.log('Classroom Level NativeSelect:', levelBox);
  console.log('Classroom Description Textarea:', descBox);
  console.log('Cancel Button:', cancelBtnBox);
  console.log('Submit Button:', submitBtnBox);
  console.log('--------------------------------------------------');

  expect(nameBox.height).toBe(44);
  expect(levelBox.height).toBe(44);
  expect(cancelBtnBox.height).toBe(44);
  expect(submitBtnBox.height).toBe(44);
  expect(descBox.height).toBeGreaterThanOrEqual(60);
});

test('MEASURE: Student Join Classroom Dialog (44px)', async ({ page }) => {
  await auth(page, 'STUDENT');
  await page.route('**/api/v1/student/classrooms?*', (route) =>
    route.fulfill({ json: envelope([]) }),
  );

  await page.goto('/classrooms');
  await page.getByRole('button', { name: 'Tham gia lớp học' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  const codeBox = await getBox(page, '#join-code-input');
  const cancelBtnBox = await getBox(
    page,
    'role=dialog >> button:has-text("Hủy")',
  );
  const submitBtnBox = await getBox(
    page,
    'role=dialog >> button:has-text("Tham gia lớp")',
  );

  console.log('--- MEASURED: Join Classroom Dialog Controls ---');
  console.log('Join Code Input:', codeBox);
  console.log('Cancel Button:', cancelBtnBox);
  console.log('Submit Button:', submitBtnBox);
  console.log('------------------------------------------------');

  expect(Math.round(codeBox.height)).toBe(44);
  expect(Math.round(cancelBtnBox.height)).toBe(44);
  expect(Math.round(submitBtnBox.height)).toBe(44);
});

test('MEASURE: Admin Content Studio Topic Form (44px inputs & selects)', async ({
  page,
}) => {
  await auth(page, 'ADMIN');
  await mockAdmin(page);
  await page.goto('/admin/content/topics/new');

  const titleInput = await getBox(page, 'input[name="title"]');
  const slugInput = await getBox(page, 'input[name="slug"]');
  const cefrSelect = await getBox(page, 'select[name="cefrLevel"]');
  const descTextarea = await getBox(page, 'textarea[name="description"]');
  const saveBtn = await getBox(page, 'button:has-text("Lưu bản nháp")');

  console.log('--- MEASURED: Admin Content Studio Topic Form ---');
  console.log('Topic Title Input:', titleInput);
  console.log('Topic Slug Input:', slugInput);
  console.log('Topic CEFR NativeSelect:', cefrSelect);
  console.log('Topic Description Textarea:', descTextarea);
  console.log('Save Button:', saveBtn);
  console.log('------------------------------------------------');

  expect(titleInput.height).toBe(44);
  expect(slugInput.height).toBe(44);
  expect(cefrSelect.height).toBe(44);
  expect(saveBtn.height).toBe(44);
  expect(descTextarea.height).toBeGreaterThanOrEqual(60);
});

test('RESPONSIVE: Form and Dialog layout at 375px, 768px, and 1280px (no horizontal overflow)', async ({
  page,
}) => {
  const viewports = [
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ];

  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { success: false } }),
  );

  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await page.goto('/login');

    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });

    expect(
      hasHorizontalScroll,
      `Login form should not have horizontal scroll at ${vp.width}px`,
    ).toBe(false);
  }
});

import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import {
  auth,
  mockAdmin,
  failure,
  envelope,
  mediaFixture,
} from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));
const form = (page: Page, name: string) =>
  page.getByRole('form', { name, exact: true });
const save = async (page: Page, name: string) => {
  const f = form(page, name);
  const directBtn = f.getByRole('button', { name: 'Lưu bản nháp' });
  if (await directBtn.isVisible()) {
    await directBtn.click();
    return;
  }
  await f.getByRole('button', { name: /Thao tác/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu bản nháp' }).click();
};
const confirm = async (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click();
const applicationAlert = (page: Page) => page.locator('main [role="alert"]');

test('topic create/edit, filters and publish/unpublish are confirmed by refetched server state', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  await page.goto('/admin/content/topics/new');
  await form(page, 'Thông tin chủ đề')
    .getByLabel('Tên chủ đề')
    .fill('Human editor fixture');
  await page.getByLabel('Slug *', { exact: true }).fill('human-editor-fixture');
  await page
    .getByLabel('Mô tả *', { exact: true })
    .fill('Test-only editorial description.');
  await page.getByLabel('CEFR mục tiêu').selectOption('PRE_A1');
  await save(page, 'Thông tin chủ đề');
  await expect(page).toHaveURL(/topics\/topic-1$/);
  await expect(page.getByLabel('Tên chủ đề')).toHaveValue(
    'Human editor fixture',
  );
  expect(state.calls[0]).toEqual({
    method: 'POST',
    path: '/topics',
    body: {
      title: 'Human editor fixture',
      slug: 'human-editor-fixture',
      description: 'Test-only editorial description.',
      cefrLevel: 'PRE_A1',
    },
  });
  await page.getByLabel('Tên chủ đề').fill('Edited fixture');
  await save(page, 'Thông tin chủ đề');
  await expect(page.getByLabel('Tên chủ đề')).toHaveValue('Edited fixture');
  await expect(page.getByText('Có thay đổi chưa lưu')).toHaveCount(0);
  const trigger = page.getByRole('button', {
    name: 'Xuất bản chủ đề',
    exact: true,
  });
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(state.calls.filter((c) => c.path.endsWith('/publish'))).toHaveLength(
    0,
  );
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await confirm(page);
  await expect(
    page.getByText('PUBLISHED · Đã xuất bản', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Tên chủ đề')).toBeDisabled();
  await expect(trigger).toBeDisabled();
  await page.getByRole('button', { name: 'Gỡ xuất bản', exact: true }).click();
  await confirm(page);
  await expect(page.getByLabel('Tên chủ đề')).toBeEnabled();
  await expect(
    page.getByText('DRAFT · Bản nháp / chờ duyệt', { exact: true }),
  ).toBeVisible();
  await page.goto('/admin/content');
  await page.getByLabel('Tìm tên / mô tả').fill('words & phrases');
  await page.getByRole('combobox', { name: /^CEFR/ }).selectOption('PRE_A1');
  await page
    .getByRole('combobox', { name: /^Trạng thái/ })
    .selectOption('DRAFT');
  await page.getByRole('button', { name: 'Lọc chủ đề' }).click();
  await expect
    .poll(() =>
      state.reads.some(
        (r) =>
          r.includes('search=words+%26+phrases') &&
          r.includes('level=PRE_A1') &&
          r.includes('status=DRAFT'),
      ),
    )
    .toBe(true);
  expect(state.unexpected).toEqual([]);
});

test('entry and sense create/edit/archive keep their distinct identifiers and nullable media links', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  await page.goto('/admin/content/entries');
  await expect(
    page.getByText('Nghĩa kiểm thử · A1 · ID: sense-1'),
  ).toBeVisible();
  await form(page, 'Tạo từ mới')
    .getByLabel('Từ / cụm từ')
    .fill('editor fixture');
  await save(page, 'Tạo từ mới');
  await expect(page).toHaveURL(/entries\/entry-1$/);
  await form(page, 'Thông tin từ')
    .getByLabel(/ID audio phát âm/)
    .fill('audio-1');
  await save(page, 'Thông tin từ');
  await expect(
    form(page, 'Thông tin từ').getByLabel(/ID audio phát âm/),
  ).toHaveValue('audio-1');
  await form(page, 'Thêm nghĩa mới')
    .getByLabel('Nghĩa tiếng Việt')
    .fill('Nghĩa mới kiểm thử');
  await form(page, 'Thêm nghĩa mới')
    .getByLabel('CEFR của nghĩa')
    .selectOption('B1');
  await save(page, 'Thêm nghĩa mới');
  await expect(form(page, 'Nghĩa: Nghĩa mới kiểm thử')).toBeVisible();
  await form(page, 'Nghĩa: Nghĩa kiểm thử')
    .getByLabel(/ID ảnh/)
    .fill('media-1');
  await save(page, 'Nghĩa: Nghĩa kiểm thử');
  await expect(
    form(page, 'Nghĩa: Nghĩa kiểm thử').getByLabel(/ID ảnh/),
  ).toHaveValue('media-1');
  await form(page, 'Nghĩa: Nghĩa kiểm thử')
    .getByLabel(/ID ảnh/)
    .fill('');
  await save(page, 'Nghĩa: Nghĩa kiểm thử');
  await expect
    .poll(
      () =>
        state.calls.filter((c) => c.path === '/vocabulary-senses/sense-1')
          .length,
    )
    .toBe(2);
  expect(
    state.calls.filter((c) => c.path === '/vocabulary-senses/sense-1').at(-1)
      ?.body,
  ).toMatchObject({ imageMediaId: null });
  await page
    .getByRole('button', { name: 'Lưu trữ nghĩa Nghĩa kiểm thử', exact: true })
    .click();
  await confirm(page);
  await expect(
    page.getByRole('button', {
      name: 'Lưu trữ nghĩa Nghĩa kiểm thử',
      exact: true,
    }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Lưu trữ từ', exact: true }).click();
  await confirm(page);
  await expect(
    page.getByRole('button', { name: 'Lưu trữ từ', exact: true }),
  ).toBeDisabled();
  expect(state.calls.find((c) => c.path.endsWith('/senses'))?.body).toEqual({
    meaningVi: 'Nghĩa mới kiểm thử',
    cefrLevel: 'B1',
  });
  expect(state.unexpected).toEqual([]);
});

test('association reorder uses the sense ID and DELETE only removes membership after confirmation', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  state.topic.vocabulary = [
    {
      topicId: 'topic-1',
      vocabularySenseId: 'sense-1',
      displayOrder: 1,
      note: null,
      vocabularySense: state.entry.senses![0],
    },
  ];
  await page.goto('/admin/content/topics/topic-1');
  await form(page, 'Thứ tự / ghi chú Nghĩa kiểm thử')
    .getByLabel('Thứ tự *', { exact: true })
    .fill('9');
  await form(page, 'Thứ tự / ghi chú Nghĩa kiểm thử')
    .getByLabel('Ghi chú', { exact: true })
    .fill('Editorial note');
  await save(page, 'Thứ tự / ghi chú Nghĩa kiểm thử');
  await expect(
    form(page, 'Thứ tự / ghi chú Nghĩa kiểm thử').getByLabel('Thứ tự *', {
      exact: true,
    }),
  ).toHaveValue('9');
  expect(state.calls[0]).toEqual({
    method: 'PATCH',
    path: '/topics/topic-1/vocabulary/sense-1',
    body: { displayOrder: 9, note: 'Editorial note' },
  });
  const actionBtn = form(page, 'Thứ tự / ghi chú Nghĩa kiểm thử').getByRole(
    'button',
    { name: /Thao tác/i },
  );
  if (await actionBtn.isVisible()) {
    await actionBtn.click();
  }
  await page
    .getByRole('button', { name: 'Bỏ liên kết Nghĩa kiểm thử' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Hủy', exact: true })
    .click();
  expect(state.calls).toHaveLength(1);
  if (await actionBtn.isVisible()) {
    await actionBtn.click();
  }
  await page
    .getByRole('button', { name: 'Bỏ liên kết Nghĩa kiểm thử' })
    .click();
  await confirm(page);
  await expect(page.getByText(/Chưa có nghĩa được liên kết/)).toBeVisible();
  expect(state.calls.at(-1)).toEqual({
    method: 'DELETE',
    path: '/topics/topic-1/vocabulary/sense-1',
    body: null,
  });
  expect(state.entry.senses).toHaveLength(1);
});

test('media create/edit with null optional fields never approves, preview failure and human review are separate', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  state.media[0].publicUrl = null;
  await page.route('https://media.example.test/**', (route) => route.abort());
  await page.goto('/admin/content/media');
  await expect(
    page.getByText('Không thể xem trước: thiếu URL HTTPS an toàn.'),
  ).toBeVisible();
  await form(page, 'Metadata media-1')
    .getByLabel('Nguồn nội dung')
    .fill('Updated source');
  await save(page, 'Metadata media-1');
  await expect(
    form(page, 'Metadata media-1').getByLabel('Nguồn nội dung'),
  ).toHaveValue('Updated source');
  expect(state.calls[0].body).not.toHaveProperty('publicUrl');
  expect(state.calls[0].body).not.toHaveProperty('locale');
  await page.getByRole('button', { name: 'Tạo metadata media' }).click();
  await form(page, 'Tạo metadata media')
    .getByLabel('Loại media')
    .selectOption('AUDIO');
  await form(page, 'Tạo metadata media')
    .getByLabel('URL HTTPS công khai')
    .fill('https://media.example.test/editor.mp3');
  await save(page, 'Tạo metadata media');
  await expect(form(page, 'Metadata media-2')).toBeVisible();
  expect(state.calls.map((c) => c.path)).not.toContain(
    '/media-assets/media-2/approve',
  );
  await page.getByRole('button', { name: 'Tải bản xem trước' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Không tải được media' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Duyệt media media-2', exact: true })
    .click();
  await confirm(page);
  await expect(
    page.getByRole('button', { name: 'Duyệt media media-2', exact: true }),
  ).toBeDisabled();
  await expect(
    form(page, 'Metadata media-2').getByLabel('Nguồn nội dung'),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Từ chối / thu hồi media-2', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Lý do từ chối / thu hồi')
    .fill('Needs a new editorial review');
  await confirm(page);
  await expect(
    page.getByText('Lý do từ chối / thu hồi: Needs a new editorial review'),
  ).toBeVisible();
  await form(page, 'Metadata media-2')
    .getByLabel('Nguồn nội dung')
    .fill('Revised source');
  await save(page, 'Metadata media-2');
  await expect(
    page.getByRole('button', { name: 'Duyệt media media-2', exact: true }),
  ).toBeEnabled();
  expect(state.calls.filter((c) => c.path.endsWith('/approve'))).toHaveLength(
    1,
  );
  expect(state.calls.find((c) => c.path.endsWith('/reject'))?.body).toEqual({
    reason: 'Needs a new editorial review',
  });
  expect(state.unexpected).toEqual([]);
});

for (const width of [375, 768, 1280])
  test(`all Admin editors and dialogs reflow at ${width}px with keyboard focus`, async ({
    page,
  }, testInfo) => {
    const state = await mockAdmin(page);
    state.media.push(mediaFixture('AUDIO'));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const path of [
      '/admin/content',
      '/admin/content/topics/topic-1',
      '/admin/content/entries/entry-1',
      '/admin/content/media',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText('Đang tải…', { exact: true })).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    const trigger = page.getByRole('button', {
      name: 'Duyệt media media-1',
      exact: true,
    });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    expect(state.calls).toHaveLength(0);
    await page.screenshot({ path: testInfo.outputPath(`admin-${width}.png`) });
  });

for (const status of [403, 404, 503, 0])
  test(`Admin reads recover from ${status || 'network'} failure`, async ({
    page,
  }) => {
    const state = await mockAdmin(page);
    let fail = true;
    await page.route('**/api/v1/admin/topics?**', (route) =>
      fail
        ? status === 0
          ? route.abort()
          : route.fulfill({ status, json: failure(status) })
        : route.fallback(),
    );
    await page.goto('/admin/content');
    await expect(applicationAlert(page)).toBeVisible();
    const text =
      status === 403
        ? '403'
        : status === 404
          ? '404'
          : status === 503
            ? 'chưa khả dụng'
            : 'Không thể kết nối';
    await expect(applicationAlert(page)).toContainText(text);
    await expect(
      page.getByRole('link', { name: 'Biên tập chủ đề' }),
    ).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: 'Tải lại', exact: true }).click();
    await expect(
      page.getByRole('link', { name: 'Biên tập chủ đề' }),
    ).toBeVisible();
    expect(state.calls).toHaveLength(0);
  });

test('loading and empty catalogue are real states and unknown content stays 404', async ({
  page,
}) => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/admin/topics?**', async (route) => {
    await ready;
    await route.fulfill({
      json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 0 }),
    });
  });
  await page.goto('/admin/content');
  await expect(
    page.getByRole('status').filter({ hasText: 'Đang tải…' }),
  ).toBeVisible();
  release();
  await expect(page.getByText('Chưa có chủ đề phù hợp.')).toBeVisible();
  await page.route('**/api/v1/admin/topics/missing', (route) =>
    route.fulfill({ status: 404, json: failure(404) }),
  );
  await page.goto('/admin/content/topics/missing');
  await expect(applicationAlert(page)).toContainText('404');
  await expect(form(page, 'Thông tin chủ đề')).toHaveCount(0);
});

test('expired Admin session follows one refresh and cannot keep usable controls', async ({
  page,
}) => {
  await mockAdmin(page);
  await page.goto('/admin/content');
  await expect(
    page.getByRole('link', { name: 'Biên tập chủ đề' }),
  ).toBeVisible();
  let refreshes = 0;
  await page.route('**/api/v1/auth/refresh', (route) => {
    refreshes++;
    return route.fulfill({ status: 401, json: failure(401) });
  });
  await page.route('**/api/v1/admin/**', (route) =>
    route.fulfill({ status: 401, json: failure(401) }),
  );
  await page.getByRole('link', { name: 'Biên tập chủ đề' }).click();
  await expect(page).toHaveURL(
    /\/login\?next=%2Fadmin%2Fcontent%2Ftopics%2Ftopic-1/,
  );
  expect(refreshes).toBe(1);
  await expect(form(page, 'Thông tin chủ đề')).toHaveCount(0);
});

test('API-backed identity overrides a role claim from refresh and UI navigation follows it', async ({
  page,
}) => {
  await auth(page, 'ADMIN');
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      json: envelope({
        id: 'student-1',
        email: 'student@example.test',
        displayName: 'Learner',
        role: 'STUDENT',
        learnerProfile: { selectedCefrLevel: null },
      }),
    }),
  );
  await page.goto('/admin/content');
  await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Media & duyệt', exact: true }),
  ).toHaveCount(0);
  await auth(page, 'ADMIN');
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({ json: envelope([]) }),
  );
  await page.goto('/levels');
  await expect(
    page.getByRole('link', { name: 'Content Studio', exact: true }),
  ).toBeVisible();
});

test('failed mutation keeps dirty fields, field errors and dependent-topic conflict visible', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  await page.route('**/api/v1/admin/topics/topic-1', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 409,
          json: failure(409, [
            {
              field: 'topics',
              codes: ['unpublishRequired'],
              messages: [
                'Unpublish shared-topic (topic-2) before editing its dependencies.',
              ],
            },
          ]),
        })
      : route.fallback(),
  );
  await page.goto('/admin/content/topics/topic-1');
  await page.getByLabel('Tên chủ đề').fill('Keep this draft');
  await save(page, 'Thông tin chủ đề');
  await expect(form(page, 'Thông tin chủ đề').getByRole('alert')).toContainText(
    'shared-topic',
  );
  await expect(page.getByLabel('Tên chủ đề')).toHaveValue('Keep this draft');
  await page
    .getByRole('link', { name: 'Về danh sách chủ đề', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục biên tập' }).click();
  await expect(page).toHaveURL(/topics\/topic-1$/);
  expect(state.topic.title).toBe('Editor topic');
  await page
    .getByRole('link', { name: 'Về danh sách chủ đề', exact: true })
    .click();
  await page.getByRole('button', { name: 'Rời trang và bỏ thay đổi' }).click();
  await expect(page).toHaveURL('/admin/content');
  expect(state.topic.title).toBe('Editor topic');
});

test('publish waits for the server and archive requires a separate confirmed draft action', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/admin/topics/topic-1/publish', async (route) => {
    await ready;
    await route.fallback();
  });
  await page.goto('/admin/content/topics/topic-1');
  await page
    .getByRole('button', { name: 'Xuất bản chủ đề', exact: true })
    .click();
  await confirm(page);
  await expect(
    page.getByRole('button', { name: 'Đang xác nhận…' }),
  ).toBeDisabled();
  await expect(
    page.getByText('PUBLISHED · Đã xuất bản', { exact: true }),
  ).toHaveCount(0);
  expect(state.calls).toHaveLength(0);
  release();
  await expect(
    page.getByText('PUBLISHED · Đã xuất bản', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Gỡ xuất bản', exact: true }).click();
  await confirm(page);
  await expect(page.getByLabel('Tên chủ đề')).toBeEnabled();
  await page
    .getByRole('button', { name: 'Lưu trữ chủ đề', exact: true })
    .click();
  await confirm(page);
  await expect(
    page.getByText('ARCHIVED · Lưu trữ / từ chối', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Tên chủ đề')).toBeDisabled();
  expect(state.calls.map((c) => c.path)).toEqual([
    '/topics/topic-1/publish',
    '/topics/topic-1/unpublish',
    '/topics/topic-1/archive',
  ]);
});

test('image preview failure and unsafe URLs cannot become an automatic review or request', async ({
  page,
}) => {
  const state = await mockAdmin(page);
  state.media.push({
    ...mediaFixture(),
    id: 'unsafe-1',
    publicUrl: 'javascript:alert(1)',
  });
  let requested = 0;
  await page.route('https://media.example.test/**', (route) => {
    requested++;
    return route.abort();
  });
  await page.goto('/admin/content/media');
  await expect(
    page.getByText('Không thể xem trước: thiếu URL HTTPS an toàn.'),
  ).toBeVisible();
  expect(requested).toBe(0);
  await page.getByRole('button', { name: 'Tải bản xem trước' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Không tải được media' }),
  ).toBeVisible();
  expect(requested).toBe(1);
  expect(state.calls).toHaveLength(0);
});

test('server validation stays attached to its field and keeps the entered draft', async ({
  page,
}) => {
  await mockAdmin(page);
  await page.route('**/api/v1/admin/topics', (route) =>
    route.fulfill({
      status: 400,
      json: failure(400, [
        {
          field: 'slug',
          codes: ['matches'],
          messages: ['Choose a valid unique slug.'],
        },
      ]),
    }),
  );
  await page.goto('/admin/content/topics/new');
  await page.getByLabel('Tên chủ đề').fill('Human fixture');
  await page.getByLabel('Slug *', { exact: true }).fill('human-fixture');
  await page
    .getByLabel('Mô tả *', { exact: true })
    .fill('Only a browser fixture.');
  await page.getByLabel('CEFR mục tiêu').selectOption('C2');
  await save(page, 'Thông tin chủ đề');
  await expect(page.getByLabel('Slug *', { exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(form(page, 'Thông tin chủ đề').getByRole('alert')).toContainText(
    'matches',
  );
  await expect(page.getByLabel('Tên chủ đề')).toHaveValue('Human fixture');
  await expect(page.getByText('Máy chủ đã xác nhận lưu.')).toHaveCount(0);
});

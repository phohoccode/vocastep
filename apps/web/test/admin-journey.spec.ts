import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin } from './admin-fixtures';

async function adminApi(page: Page, options: { publishError?: boolean } = {}) {
  const state = await mockAdmin(page);
  state.publishError = !!options.publishError;
  return () => state.calls.length;
}

test('anonymous users are redirected to login with a safe admin next path', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 401,
      json: {
        success: false,
        message: 'Authentication is required',
        error: { code: 'UNAUTHORIZED', details: [] },
        requestId: 'anonymous-admin',
      },
    }),
  );
  await page.goto('/admin/content');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fcontent/);
});

test('student and teacher identities receive a clear forbidden state with no admin controls', async ({
  page,
}) => {
  for (const role of ['STUDENT', 'TEACHER'] as const) {
    await auth(page, role);
    await page.goto('/admin/content');
    await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tạo chủ đề' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tạo chủ đề' })).toHaveCount(0);
    await page.reload();
  }
});

test.describe('admin content studio', () => {
  test.beforeEach(async ({ page }) => {
    await auth(page, 'ADMIN');
  });

  test('loads overview from the documented admin contract and has no horizontal overflow at target widths', async ({
    page,
  }) => {
    await adminApi(page);
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/content');
      await expect(
        page.getByRole('heading', { name: 'Chủ đề từ vựng' }),
      ).toBeVisible();
      await expect(
        page.getByText('DRAFT · Bản nháp / chờ duyệt'),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  });

  test('topic form validates fields and displays server publication-readiness details', async ({
    page,
  }) => {
    await adminApi(page, { publishError: true });
    await page.goto('/admin/content/topics/topic-1');
    await expect(
      page.getByRole('heading', { name: 'Biên tập chủ đề' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Xuất bản chủ đề' }).click();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
      'minimumFiveSenses',
    );
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('DRAFT · Bản nháp / chờ duyệt')).toBeVisible();
  });

  test('draft media is shown accurately and approval is never automatic', async ({
    page,
  }) => {
    const count = await adminApi(page);
    await page.goto('/admin/content/media');
    await expect(
      page.getByRole('heading', { name: 'Media & duyệt metadata' }),
    ).toBeVisible();
    await expect(page.getByText('DRAFT · Bản nháp / chờ duyệt')).toBeVisible();
    await expect(page.getByText('Editor source')).toBeVisible();
    expect(count()).toBe(0);
    await expect(
      page.getByRole('button', { name: /^Duyệt/ }),
    ).toBeVisible();
  });

  test('create topic does not invent content and preserves field-level validation', async ({
    page,
  }) => {
    await adminApi(page);
    await page.goto('/admin/content/topics/new');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(
      page.getByRole('form', { name: 'Thông tin chủ đề' }).getByRole('alert'),
    ).toContainText('Trường này là bắt buộc');
    await expect(page.getByLabel('Tên chủ đề')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  test('uses documented CRUD routes for entry, sense, association and media review', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    const state = await mockAdmin(page);

    await page.goto('/admin/content/entries/entry-1');
    await expect(
      page.getByRole('heading', { name: 'Biên tập từ & nghĩa' }),
    ).toBeVisible();
    await page.getByLabel('IPA').fill('/ˈfɪkstʃə/');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).first().click();
    await page.getByLabel('Nghĩa tiếng Việt').last().fill('Nghĩa đã sửa');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).last().click();
    await expect
      .poll(() =>
        state.calls.some(
          (call) =>
            call.method === 'PATCH' &&
            call.path === '/vocabulary-senses/sense-1',
        ),
      )
      .toBe(true);

    await page.goto('/admin/content/topics/topic-1');
    await page
      .getByRole('button', { name: '+ Thêm từ / nghĩa vào chủ đề' })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Thêm vào chủ đề' })
      .first()
      .click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect
      .poll(() =>
        state.calls.some(
          (call) =>
            call.method === 'POST' &&
            call.path === '/topics/topic-1/vocabulary',
        ),
      )
      .toBe(true);
    const actionBtn = page.getByRole('button', { name: /Thao tác/i });
    if (await actionBtn.isVisible()) {
      await actionBtn.click();
    }
    await page.getByRole('button', { name: /Bỏ liên kết/ }).click();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect
      .poll(() =>
        state.calls.some(
          (call) =>
            call.method === 'DELETE' &&
            call.path === '/topics/topic-1/vocabulary/sense-1',
        ),
      )
      .toBe(true);

    await page.goto('/admin/content/media');
    await page.getByRole('button', { name: /^Duyệt/ }).click();
    await expect(
      page.getByText(/Duyệt là xác nhận của con người/),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect
      .poll(() =>
        state.calls.some(
          (call) =>
            call.method === 'POST' &&
            call.path === '/media-assets/media-1/approve',
        ),
      )
      .toBe(true);
    expect(
      state.calls.filter((call) => call.path.endsWith('/approve')),
    ).toHaveLength(1);
  });

  test('shows API-disabled guidance and an unsupported-route 404', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    await page.route('**/api/v1/admin/topics**', (route) =>
      route.fulfill({
        status: 503,
        json: {
          success: false,
          message: 'Unavailable',
          error: { code: 'SERVICE_UNAVAILABLE', details: [] },
          requestId: 'admin-503',
        },
      }),
    );
    await page.goto('/admin/content');
    await expect(page.locator('main [role="alert"]')).toContainText(
      'API hoặc xác thực chưa khả dụng',
    );
    await expect(page.getByRole('button', { name: 'Tải lại' })).toBeVisible();

    await page.goto('/admin/content/unknown');
    await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Trở về Content Studio' }),
    ).toBeVisible();
  });
});

import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin, failure } from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

const form = (page: Page, name: string) =>
  page.getByRole('form', { name, exact: true });

test.describe('Admin Content Studio — UX Usability, Smart Forms & Validation', () => {
  test('publication readiness checklist is visible on topic page and reflects server criteria', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.goto('/admin/content/topics/topic-1');

    // Checklist widget should be clearly visible with Friendly EdTech card
    await expect(page.getByText('Điều kiện xuất bản chủ đề')).toBeVisible();
    await expect(page.getByText(/Chưa đủ điều kiện/)).toBeVisible();

    // Check individual criteria labels
    await expect(page.getByText('Thông tin chủ đề cơ bản')).toBeVisible();
    await expect(page.getByText('Số lượng nghĩa từ vựng')).toBeVisible();
    await expect(page.getByText('Đồng nhất cấp độ CEFR')).toBeVisible();
    await expect(page.getByText('Hình ảnh minh họa đã duyệt')).toBeVisible();
    await expect(page.getByText('Âm thanh phát âm đã duyệt')).toBeVisible();

    // Hover or check actionable hints
    await expect(
      page.getByText(/Hiện có 0\/5 nghĩa\. Cần liên kết thêm/),
    ).toBeVisible();
  });

  test('smart slug generation derives slug from title on new topic creation and preserves manual edit', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.goto('/admin/content/topics/new');

    const titleInput = page.getByRole('textbox', { name: 'Tên chủ đề *' });
    const slugInput = page.getByLabel('Slug *', { exact: true });

    // Type Vietnamese title and verify slug is auto-generated
    await titleInput.fill('Từ Vựng Du Lịch & Khách Sạn');
    await expect(slugInput).toHaveValue('tu-vung-du-lich-khach-san');

    // Manually customize slug
    await slugInput.fill('custom-travel-hotel');

    // Update title; custom slug should be preserved
    await titleInput.fill('Từ Vựng Du Lịch Mùa Hè 2026');
    await expect(slugInput).toHaveValue('custom-travel-hotel');

    // Click auto-generate button to re-sync
    const regenBtn = page.getByRole('button', {
      name: 'Tự động tạo slug',
    });
    await expect(regenBtn).toBeVisible();
    await regenBtn.click();
    await expect(slugInput).toHaveValue('tu-vung-du-lich-mua-he-2026');
  });

  test('server validation failure renders Friendly EdTech error with actionable next steps and preserves draft', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.route('**/api/v1/admin/topics/topic-1/publish', (route) =>
      route.fulfill({
        status: 400,
        json: failure(400, [
          {
            field: 'vocabulary',
            codes: ['minimumFiveSenses'],
            messages: [
              'Attach at least five distinct vocabulary senses before publishing.',
            ],
          },
          {
            field: 'vocabulary.0.image',
            codes: ['mediaRequired'],
            messages: ['Attach a usable approved image asset.'],
          },
        ]),
      }),
    );

    await page.goto('/admin/content/topics/topic-1');
    const trigger = page.getByRole('button', {
      name: 'Xuất bản chủ đề',
      exact: true,
    });
    await trigger.click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Xác nhận' })
      .click();

    // Alert renders Friendly EdTech copy with 5-level UX hierarchy
    const alert = page.locator('main [role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Chủ đề chưa thể xuất bản');
    await expect(alert).toContainText(
      'Bạn cần hoàn tất một vài mục trước khi xuất bản:',
    );
    await expect(alert).toContainText('Chi tiết cần khắc phục:');
    await expect(alert).toContainText('Thêm ít nhất 5 mục từ vựng');
    await expect(alert).toContainText('Việc cần làm tiếp theo:');

    // Close the confirmation dialog to return to the editor form
    await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click();

    // Form retains its draft inputs
    await expect(
      page.getByRole('textbox', { name: 'Tên chủ đề *' }),
    ).toHaveValue('Editor topic');
  });

  test('client-side required field validation focuses the invalid field and prevents empty submit', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.goto('/admin/content/topics/topic-1');

    const titleInput = page.getByRole('textbox', { name: 'Tên chủ đề *' });
    await titleInput.fill('');
    await form(page, 'Thông tin chủ đề')
      .getByRole('button', { name: 'Lưu bản nháp' })
      .click();

    // Field-level error is displayed and marked invalid accessibly
    await expect(
      page.getByText('Trường này là bắt buộc.').first(),
    ).toBeVisible();
    await expect(titleInput).toHaveAttribute('aria-invalid', 'true');
    await expect(titleInput).toBeFocused();
  });

  for (const width of [375, 768, 1280]) {
    test(`admin topic editor reflows cleanly at ${width}px without horizontal overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await mockAdmin(page);
      await page.goto('/admin/content/topics/topic-1');

      await expect(page.getByText('Điều kiện xuất bản chủ đề')).toBeVisible();
      await expect(
        page.getByRole('textbox', { name: 'Tên chủ đề *' }),
      ).toBeVisible();

      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }
});

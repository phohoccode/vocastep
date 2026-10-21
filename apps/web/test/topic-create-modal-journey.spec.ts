import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin } from './admin-fixtures';

test.describe('topic create modal on topics overview', () => {
  test.beforeEach(async ({ page }) => {
    await auth(page, 'ADMIN');
  });

  test('clicking "Tạo chủ đề" opens modal dialog without navigating away from topics overview', async ({
    page,
  }) => {
    const state = await mockAdmin(page);
    await page.goto('/admin/content');

    // Button should be visible on topics list
    const createButton = page.getByRole('button', { name: 'Tạo chủ đề' });
    await expect(createButton).toBeVisible();

    // Click button to open modal
    await createButton.click();

    // Verify modal is displayed and URL did NOT change to /admin/content/topics/new
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', { name: 'Tạo chủ đề' }),
    ).toBeVisible();
    expect(page.url()).toContain('/admin/content');
    expect(page.url()).not.toContain('/admin/content/topics/new');

    // Test validation: submit empty form
    await dialog.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(dialog.getByText('Trường này là bắt buộc').first()).toBeVisible();

    // Test auto-slug generation from Vietnamese diacritics
    await dialog.getByLabel('Tên chủ đề *').fill('Gia đình & Mái ấm');
    await expect(dialog.getByLabel('Slug *')).toHaveValue('gia-dinh-mai-am');

    // Fill remaining required fields
    await dialog.getByLabel('CEFR mục tiêu *').selectOption('A1');
    await dialog
      .getByLabel('Mô tả *')
      .fill('Từ vựng chủ đề gia đình và mái ấm thân thương.');

    // Save as draft (stay on list)
    await dialog.getByRole('button', { name: 'Lưu bản nháp' }).click();

    // Modal should close
    await expect(dialog).toHaveCount(0);

    // Feedback banner should be visible on topics overview
    await expect(
      page.getByText('Đã tạo chủ đề Gia đình & Mái ấm thành công!'),
    ).toBeVisible();
    await expect(
      page.getByRole('status').getByRole('link', { name: 'Biên tập chủ đề' }),
    ).toBeVisible();

    // Verify the API mutation payload was properly recorded
    const createCall = state.calls.find(
      (c) => c.method === 'POST' && c.path === '/topics',
    );
    expect(createCall).toBeDefined();
    expect(createCall?.body).toMatchObject({
      title: 'Gia đình & Mái ấm',
      slug: 'gia-dinh-mai-am',
      cefrLevel: 'A1',
      description: 'Từ vựng chủ đề gia đình và mái ấm thân thương.',
    });
  });

  test('modal cancel button closes dialog and discards state', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.goto('/admin/content');

    await page.getByRole('button', { name: 'Tạo chủ đề' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Tên chủ đề *').fill('Chủ đề hủy');
    await dialog.getByRole('button', { name: 'Hủy' }).click();

    await expect(dialog).toHaveCount(0);
  });

  test('"Lưu & Mở biên tập" creates topic and redirects to topic editor', async ({
    page,
  }) => {
    await mockAdmin(page);
    await page.goto('/admin/content');

    await page.getByRole('button', { name: 'Tạo chủ đề' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Tên chủ đề *').fill('Everyday Objects');
    await dialog.getByLabel('CEFR mục tiêu *').selectOption('A2');
    await dialog.getByLabel('Mô tả *').fill('Common household items.');

    await dialog.getByRole('button', { name: 'Lưu & Mở biên tập' }).click();

    // Should redirect to the topic editor
    await expect(page).toHaveURL(/\/admin\/content\/topics\/topic-1$/);
    await expect(
      page.getByRole('heading', { name: 'Biên tập chủ đề' }),
    ).toBeVisible();
  });
});

import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin } from './admin-fixtures';

/**
 * Stage 4 Admin Enrichment UI — Browser Journey Tests
 *
 * NOTE: MOCKED UI ONLY
 * These browser journey tests run in mock mode via Playwright route interception.
 * They verify UI layout, responsive display, candidate comparison, license gate enforcement,
 * overwrite confirmation, and accessibility behavior.
 * They do NOT call live external commercial dictionary APIs (which remain strictly disabled).
 */

test.describe('Enrichment Studio — Browser Journey & Verification [MOCKED UI ONLY]', () => {
  for (const width of [1280, 768, 375]) {
    test(`full enrichment lookup, review and license gate flow at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await auth(page, 'ADMIN');
      await mockAdmin(page);

      // 1. Navigate to Entry Editor for entry-1
      await page.goto('/admin/content/entries/entry-1');
      await expect(
        page.getByRole('heading', { name: /Biên tập từ & nghĩa/i }),
      ).toBeVisible();

      // 2. Locate and click "Tra cứu từ điển & CEFR" button
      const openModalBtn = page
        .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
        .first();
      await expect(openModalBtn).toBeVisible();
      await openModalBtn.click();

      // 3. Verify modal opens with correct title and description
      const modalTitle = page.getByRole('heading', {
        name: /Làm giàu từ điển & Đề xuất CEFR/i,
      });
      await expect(modalTitle).toBeVisible();

      // 4. Perform candidate search
      const queryInput = page.getByRole('textbox', {
        name: /Từ khóa tra cứu/i,
      });
      await queryInput.fill('bank');
      const searchBtn = page.getByRole('button', { name: /Tra cứu bổ sung/i });
      await expect(searchBtn).toBeVisible();
      await searchBtn.click();

      // 5. Verify candidates list is rendered
      await expect(page.getByText(/Danh sách đề xuất/i)).toBeVisible();

      // Candidate 1: Approved synthetic candidate
      const approvedCard = page
        .getByRole('radio')
        .filter({ hasText: /Synthetic Offline Dictionary/i })
        .first();
      await expect(approvedCard).toBeVisible();
      await expect(page.getByText(/Giấy phép hợp lệ/i).first()).toBeVisible();

      // Candidate 2: Unverified Free Dictionary candidate
      const unverifiedCard = page
        .getByRole('radio')
        .filter({ hasText: /Free Dictionary API/i })
        .first();
      await expect(unverifiedCard).toBeVisible();
      await expect(page.getByText(/Chặn bản quyền/i).first()).toBeVisible();

      // 6. Test License Blocking Gate:
      // Clicking unverified candidate must DISABLE the apply button!
      await unverifiedCard.click();
      const applyBtn = page.getByRole('button', {
        name: /Áp dụng vào bản nháp/i,
      });
      await expect(applyBtn).toBeDisabled();
      await expect(
        page.getByText(/Giấy phép nguồn chưa được duyệt/i),
      ).toBeVisible();

      // 7. Select Approved Candidate:
      // Clicking approved candidate must ENABLE the apply button!
      await approvedCard.click();
      await expect(
        page.getByText(/Sẵn sàng áp dụng vào bản nháp/i),
      ).toBeVisible();
      await expect(applyBtn).toBeEnabled();

      // 8. Verify Side-by-Side Comparison View
      await expect(
        page.getByText(/So sánh dữ liệu & Chọn trường áp dụng/i),
      ).toBeVisible();
      await expect(page.getByText('Hiện tại trong DB:').first()).toBeVisible();
      await expect(
        page.getByText('Giá trị đề xuất (Có thể chỉnh sửa):').first(),
      ).toBeVisible();

      // 9. Close modal
      const closeBtn = page.getByRole('button', { name: 'Đóng' }).first();
      await closeBtn.click();
      await expect(modalTitle).not.toBeVisible();
    });
  }

  test('sense-level enrichment trigger opens modal targeting specific sense', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    await page.goto('/admin/content/entries/entry-1');

    // Click "Làm giàu nghĩa này" inside SenseForm
    const enrichSenseBtn = page
      .getByRole('button', { name: /Làm giàu nghĩa này/i })
      .first();
    await expect(enrichSenseBtn).toBeVisible();
    await enrichSenseBtn.click();

    // Verify modal opened
    await expect(
      page.getByRole('heading', {
        name: /Làm giàu từ điển & Đề xuất CEFR/i,
      }),
    ).toBeVisible();
  });

  test('modal footer is pinned and clearly visible without cutoff on short viewports', async ({
    page,
  }) => {
    // Typical laptop screen or short viewport (1024x680)
    await page.setViewportSize({ width: 1024, height: 680 });
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    await page.goto('/admin/content/entries/entry-1');
    const openModalBtn = page
      .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
      .first();
    await openModalBtn.click();

    // Verify modal is open
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    // Verify footer and close button are rendered and strictly within viewport bounds
    const closeBtn = modal.getByRole('button', { name: 'Đóng' }).first();
    await expect(closeBtn).toBeVisible();

    const box = await closeBtn.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.y + box.height).toBeLessThanOrEqual(680);
      expect(box.y).toBeGreaterThan(0);
    }
  });
});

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

      // 1. Navigate to Entry Editor for entry-1 with topicId context
      await page.goto('/admin/content/entries/entry-1?topicId=topic-1');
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

  test('topicless lookup: searches and compares candidates without topic, prompts for topic only upon apply', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    // Navigate to Entry Editor without topicId in URL
    await page.goto('/admin/content/entries/entry-1');
    const openModalBtn = page
      .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
      .first();
    await openModalBtn.click();

    // Check modal opened
    const modal = page.getByRole('dialog').first();
    await expect(modal).toBeVisible();

    // Context bar shows independent lookup option
    await expect(
      page.getByText(/Chưa chọn \(Tra cứu độc lập\)/i),
    ).toBeVisible();

    // Search button is NOT disabled!
    const searchBtn = page.getByRole('button', { name: /Tra cứu bổ sung/i });
    await expect(searchBtn).toBeEnabled();

    // Run lookup for 'bank'
    const queryInput = page.getByRole('textbox', {
      name: /Từ khóa tra cứu/i,
    });
    await queryInput.fill('bank');
    await searchBtn.click();

    // Verify candidates are rendered
    await expect(page.getByText(/Danh sách đề xuất/i)).toBeVisible();

    // Footer shows indication that topic will be chosen upon applying
    await expect(
      page.getByText(/Tra cứu độc lập — Sẽ chọn chủ đề khi bấm Áp dụng/i),
    ).toBeVisible();

    await modal.screenshot({ path: 'test-results/enrichment-topicless-candidates.png' });

    // Select the approved candidate
    const approvedCard = page
      .getByRole('radio')
      .filter({ hasText: /Synthetic Offline Dictionary/i })
      .first();
    await approvedCard.click();

    // Click "Áp dụng vào bản nháp" -> Opens Topic Selection Prompt Dialog!
    const applyBtn = page.getByRole('button', {
      name: /Áp dụng vào bản nháp/i,
    });
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    // Verify prompt dialog is shown
    await expect(
      page.getByRole('heading', { name: /Chọn Chủ đề để lưu bản nháp/i }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /Tra cứu từ điển được thực hiện độc lập\. Để áp dụng dữ liệu và lưu vết kiểm duyệt/i,
      ),
    ).toBeVisible();

    await page.screenshot({ path: 'test-results/enrichment-topic-prompt.png' });

    // Select topic in prompt and confirm
    const promptSelect = page.locator('#prompt-topic-select');
    await expect(promptSelect).toBeVisible();
    await promptSelect.selectOption('topic-1');

    const confirmApplyBtn = page.getByRole('button', {
      name: /Xác nhận & Áp dụng/i,
    });
    await expect(confirmApplyBtn).toBeEnabled();
    await confirmApplyBtn.click();

    // Verify apply completed and prompt closed
    await expect(
      page.getByRole('heading', { name: /Chọn Chủ đề để lưu bản nháp/i }),
    ).not.toBeVisible();
  });

  test('PUBLISHED entry read-only mode: allows dictionary lookup and comparison but locks apply button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await auth(page, 'ADMIN');

    const adminState = await mockAdmin(page);
    adminState.entry.headword = 'departure';
    adminState.entry.status = 'PUBLISHED';
    if (adminState.entry.senses?.[0]) {
      adminState.entry.senses[0].meaningVi = 'Sự khởi hành, rời đi';
      adminState.entry.senses[0].status = 'PUBLISHED';
    }

    await page.goto('/admin/content/entries/entry-1');
    const openModalBtn = page
      .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
      .first();
    await openModalBtn.click();

    const modal = page.getByRole('dialog').first();
    await expect(modal).toBeVisible();

    // Check informative read-only banner is displayed (not blocking)
    await expect(
      page.getByText(
        /Chế độ tra cứu & đối chiếu \(Nội dung PUBLISHED\): Bạn có thể tự do tra cứu từ điển/i,
      ),
    ).toBeVisible();

    // Search button is active
    const searchBtn = page.getByRole('button', { name: /Tra cứu bổ sung/i });
    await expect(searchBtn).toBeEnabled();

    // Perform search
    const queryInput = page.getByRole('textbox', {
      name: /Từ khóa tra cứu/i,
    });
    await queryInput.fill('bank');
    await searchBtn.click();

    // Candidates are displayed for review
    await expect(page.getByText(/Danh sách đề xuất/i)).toBeVisible();

    // Select candidate
    const candidateCard = page
      .getByRole('radio')
      .filter({ hasText: /Synthetic Offline Dictionary/i })
      .first();
    await candidateCard.click();

    // Apply button MUST be disabled because content is PUBLISHED!
    const applyBtn = page.getByRole('button', {
      name: /Áp dụng vào bản nháp/i,
    });
    await expect(applyBtn).toBeDisabled();

    await modal.screenshot({ path: 'test-results/enrichment-published-readonly.png' });

    // Footer clearly indicates read-only status
    await expect(
      page.getByText(/Nội dung PUBLISHED — Chỉ xem đối chiếu, không thể ghi/i),
    ).toBeVisible();
  });

  test('fullscreen mode toggle: expands modal to occupy full viewport and toggles back', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    await page.goto('/admin/content/entries/entry-1');
    const openModalBtn = page
      .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
      .first();
    await openModalBtn.click();

    const modal = page.getByRole('dialog').first();
    await expect(modal).toBeVisible();

    // Find the fullscreen button
    const fullscreenBtn = page.getByRole('button', { name: /Toàn màn hình/i });
    await expect(fullscreenBtn).toBeVisible();

    // Click to maximize
    await fullscreenBtn.click();

    // Now button switches to "Thu nhỏ cửa sổ"
    const minimizeBtn = page.getByRole('button', { name: /Thu nhỏ cửa sổ/i });
    await expect(minimizeBtn).toBeVisible();

    // Verify modal occupies full viewport size
    await expect.poll(async () => {
      const box = await modal.boundingBox();
      return box ? { width: Math.round(box.width), height: Math.round(box.height) } : null;
    }, { timeout: 3000 }).toEqual({ width: 1280, height: 900 });

    // Perform search in fullscreen mode
    const searchBtn = page.getByRole('button', { name: /Tra cứu bổ sung/i });
    const queryInput = page.getByRole('textbox', { name: /Từ khóa tra cứu/i });
    await queryInput.fill('bank');
    await searchBtn.click();
    await expect(page.getByText(/Danh sách đề xuất/i)).toBeVisible();

    // Select first candidate
    const firstCandidate = page.getByRole('radio').first();
    await firstCandidate.click();

    // Capture screenshot of results in fullscreen mode
    await page.screenshot({ path: 'test-results/enrichment-fullscreen-results.png' });

    // Click minimize to toggle back
    await minimizeBtn.click();
    await expect(page.getByRole('button', { name: /Toàn màn hình/i })).toBeVisible();
  });

  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    test(`responsive check at ${width}px: topicless modal layout has no horizontal page spill and accessible controls`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await auth(page, 'ADMIN');
      await mockAdmin(page);

      await page.goto('/admin/content/entries/entry-1');
      const openModalBtn = page
        .getByRole('button', { name: /Tra cứu từ điển & CEFR/i })
        .first();
      await openModalBtn.click();

      const modal = page.getByRole('dialog').first();
      await expect(modal).toBeVisible();

      // Check search input and button are visible
      const queryInput = page.getByRole('textbox', {
        name: /Từ khóa tra cứu/i,
      });
      await expect(queryInput).toBeVisible();

      const searchBtn = page.getByRole('button', { name: /Tra cứu bổ sung/i });
      await expect(searchBtn).toBeVisible();

      const closeBtn = modal.getByRole('button', { name: 'Đóng' }).first();
      await expect(closeBtn).toBeVisible();

      // Verify no horizontal document scroll spill
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(width + 5);
    });
  }
});



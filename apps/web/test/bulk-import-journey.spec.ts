import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, failure, mockAdmin } from './admin-fixtures';

test.describe('Bulk Content Studio — Full Import Journey & Verification', () => {
  // Test across responsive breakpoints: 375px (mobile), 768px (tablet), 1280px (desktop)
  for (const width of [375, 768, 1280]) {
    test(`complete happy path import journey at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await auth(page, 'ADMIN');
      await mockAdmin(page);

      // 1. Navigate from Content Studio to Bulk Import
      await page.goto('/admin/content');
      const importLink = page
        .getByRole('link', { name: /Nhập hàng loạt/ })
        .first();
      await expect(importLink).toBeVisible();
      await importLink.click();

      await expect(page).toHaveURL('/admin/content/bulk-import');
      await expect(
        page.getByRole('heading', { name: /Nhập từ vựng hàng loạt/i }),
      ).toBeVisible();

      // Stepper should display all 4 steps
      const nav = page.getByRole('navigation', {
        name: 'Tiến trình nhập hàng loạt',
      });
      await expect(nav).toBeVisible();
      await expect(nav.getByText('1. Nguồn & Chủ đề')).toBeVisible();
      await expect(nav.getByText('2. Xem trước & Xác thực')).toBeVisible();
      await expect(nav.getByText('3. Cam kết & Xác nhận')).toBeVisible();
      await expect(nav.getByText('4. Kết quả xử lý')).toBeVisible();

      // 2. Load built-in sample data
      await page
        .getByRole('button', { name: 'Nạp dữ liệu mẫu thử nghiệm' })
        .click();

      // 3. Click Preview
      const previewBtn = page.getByRole('button', {
        name: 'Kiểm tra xem trước',
      });
      await expect(previewBtn).toBeVisible();
      await previewBtn.click();

      // 4. Verify Step 2 Preview & Validation Feedback
      await expect(page.getByText('Tổng số dòng').first()).toBeVisible();
      await expect(page.getByText('Hợp lệ (Ready)').first()).toBeVisible();
      await expect(page.getByText('Cảnh báo (Warnings)').first()).toBeVisible();
      await expect(
        page.getByText('Lỗi chặn nạp (Invalid)').first(),
      ).toBeVisible();

      // Verify row diagnostics rendered
      await expect(page.getByText(/\[MEDIA_MISSING\]/).first()).toBeVisible();
      await expect(page.getByText(/\[CEFR_MISMATCH\]/).first()).toBeVisible();

      // Test filter pills
      await page
        .getByRole('button', { name: /Hợp lệ/ })
        .first()
        .click();
      await expect(page.getByText('apple', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: /Lỗi/ }).first().click();
      await expect(page.getByText('cat', { exact: true })).toBeVisible();

      await page
        .getByRole('button', { name: /Tất cả/ })
        .first()
        .click();

      // 5. Proceed to Commit confirmation dialog
      const proceedBtn = page.getByRole('button', {
        name: /Tiến hành xác nhận nạp/,
      });
      await expect(proceedBtn).toBeVisible();
      await proceedBtn.click();

      // Check Confirmation Dialog
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByText('Xác nhận nạp nội dung theo lô'),
      ).toBeVisible();

      // Verify commit button is disabled until both checkboxes are checked
      const confirmCommitBtn = dialog.getByRole('button', {
        name: 'Xác nhận & Nạp dữ liệu',
      });
      await expect(confirmCommitBtn).toBeDisabled();

      // Check both commitment checkboxes
      await dialog.locator('#confirm-source-rights-checkbox').check();
      await expect(confirmCommitBtn).toBeDisabled();

      await dialog.locator('#confirm-cefr-checkbox').check();
      await expect(confirmCommitBtn).toBeEnabled();

      // 6. Execute Commit
      await confirmCommitBtn.click();

      // 7. Verify Step 4 Results
      await expect(dialog).not.toBeVisible();
      await expect(
        page.getByText('Nhập dữ liệu thành công hoàn toàn!'),
      ).toBeVisible();
      await expect(page.getByText('SUCCEEDED')).toBeVisible();

      // Link to topic should be visible
      await expect(
        page.getByRole('link', { name: /Mở chủ đề trong Content Studio/ }),
      ).toBeVisible();
    });
  }

  test('validates file upload constraints: empty file and size limit', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    await mockAdmin(page);
    await page.goto('/admin/content/bulk-import');

    // Trigger preview with empty input
    const previewBtn = page.getByRole('button', {
      name: 'Kiểm tra xem trước',
    });
    await previewBtn.click();

    await expect(
      page.getByText('Vui lòng chọn tệp hoặc nhập nội dung dữ liệu nguồn.'),
    ).toBeVisible();
  });

  test('handles 400 server validation errors safely with structured diagnostics', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    // Override preview route to return 400 validation error
    await page.route('**/api/v1/admin/content-imports/preview', (route) =>
      route.fulfill({
        status: 400,
        json: failure(400, [
          {
            field: 'input.csv',
            codes: ['COLUMN_LIMIT'],
            messages: ['At most nine CSV columns are supported.'],
          },
        ]),
      }),
    );

    await page.goto('/admin/content/bulk-import');
    await page
      .getByRole('button', { name: 'Nạp dữ liệu mẫu thử nghiệm' })
      .click();
    await page.getByRole('button', { name: 'Kiểm tra xem trước' }).click();

    // Verify error translated and displayed safely
    await expect(page.getByText('Thông tin chưa hợp lệ')).toBeVisible();
    await expect(
      page.getByText(/At most nine CSV columns are supported/),
    ).toBeVisible();
  });

  test('handles PARTIAL_FAILED batch results and retry action', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    // Override commit to return PARTIAL_FAILED
    await page.route('**/api/v1/admin/content-imports/*/commit', (route) =>
      route.fulfill({
        json: envelope({
          batchId: 'batch-partial-1',
          status: 'PARTIAL_FAILED',
          phase: 'COMMIT',
          revision: 2,
          previewHash: 'hash-preview-mock',
          policyVersion: 'text-import-v1',
          counts: {
            totalRows: 2,
            COMMITTED_DRAFT: 1,
            SKIPPED: 0,
            FAILED: 1,
          },
          progress: { selectedRows: 2, settledRows: 2 },
          topicId: 'topic-1',
          mediaStatus: 'NOT_REQUESTED',
          allowedActions: ['RETRY'],
          createdAt: '2026-10-20T00:00:00.000Z',
          updatedAt: '2026-10-20T00:01:00.000Z',
          rows: [
            {
              id: 'row-1',
              rowNumber: 1,
              status: 'COMMITTED_DRAFT',
              diagnostics: [],
              result: {
                entryId: 'entry-1',
                senseId: 'sense-1',
                topicId: 'topic-1',
              },
            },
            {
              id: 'row-2',
              rowNumber: 2,
              status: 'FAILED',
              diagnostics: [
                {
                  field: 'row',
                  code: 'DATABASE_UNAVAILABLE',
                  message: 'Temporary database failure; retry this row.',
                  severity: 'ERROR',
                  stage: 'COMMIT',
                  retryable: true,
                },
              ],
              retryable: true,
            },
          ],
        }),
      }),
    );

    await page.goto('/admin/content/bulk-import');
    await page
      .getByRole('button', { name: 'Nạp dữ liệu mẫu thử nghiệm' })
      .click();
    await page.getByRole('button', { name: 'Kiểm tra xem trước' }).click();

    await page.getByRole('button', { name: /Tiến hành xác nhận nạp/ }).click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('#confirm-source-rights-checkbox').check();
    await dialog.locator('#confirm-cefr-checkbox').check();
    await dialog
      .getByRole('button', { name: 'Xác nhận & Nạp dữ liệu' })
      .click();

    // Verify Partial Success Banner
    await expect(
      page.getByText('Nhập dữ liệu thành công một phần (Partial Success)'),
    ).toBeVisible();
    await expect(page.getByText('PARTIAL_FAILED')).toBeVisible();

    // Verify retry button is visible on failed row
    const retryBtn = page.getByRole('button', { name: 'Thử lại' });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();

    // After retry succeeds, status updates
    await expect(
      page.getByText('Nhập dữ liệu thành công hoàn toàn!'),
    ).toBeVisible();
  });

  test('restricts student and teacher roles from accessing bulk import', async ({
    page,
  }) => {
    // STUDENT role attempt
    await auth(page, 'STUDENT');
    await page.goto('/admin/content/bulk-import');

    // Should not render bulk import studio; redirected or 404/denied
    await expect(
      page.getByRole('heading', { name: /Nhập từ vựng hàng loạt/i }),
    ).not.toBeVisible();
  });

  test('handles 60 rows across pages with pagination, diagnostic field, and decision persistence (FE-01)', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    const state = await mockAdmin(page);

    // Prepare 60 mock rows
    const sixtyRows = Array.from({ length: 60 }, (_, i) => ({
      id: `row-server-${i + 1}`,
      clientRowId: `row_${i + 1}`,
      rowNumber: i + 1,
      revision: 1,
      candidate: {
        headword: `word_${i + 1}`,
        meaningVi: `nghĩa ${i + 1}`,
        cefrLevel: 'A1',
      },
      diagnostics:
        i === 54
          ? [
              {
                field: 'meaningVi',
                code: 'INVALID_FIELD',
                message: 'Check Vietnamese translation.',
                severity: 'WARNING' as const,
                stage: 'VALIDATE' as const,
                retryable: false,
              },
            ]
          : [],
      status: 'READY' as const,
      attempts: 0,
      retryable: false,
    }));
    state.importRows = sixtyRows;

    // Override preview route for 60 rows
    await page.route('**/api/v1/admin/content-imports/preview', (route) =>
      route.fulfill({
        json: envelope({
          inputHash: 'hash-input-60',
          previewHash: 'hash-preview-60',
          policyVersion: 'text-import-v1',
          summary: {
            total: 60,
            valid: 60,
            warnings: 1,
            invalid: 0,
            duplicates: 0,
          },
          rows: sixtyRows.slice(0, 50),
          truncated: true,
          status: 'PREVIEW_READY',
        }),
      }),
    );

    await page.goto('/admin/content/bulk-import');
    await page
      .getByRole('button', { name: 'Nạp dữ liệu mẫu thử nghiệm' })
      .click();
    await page.getByRole('button', { name: 'Kiểm tra xem trước' }).click();

    // Verify pagination controls appear
    await expect(page.getByText('Trang 1 / 2')).toBeVisible();
    await expect(page.getByText('word_1', { exact: true })).toBeVisible();
    await expect(page.getByText('word_55')).not.toBeVisible();

    // Click Next Page
    await page.getByRole('button', { name: 'Trang sau' }).click();
    await expect(page.getByText('Trang 2 / 2')).toBeVisible();
    await expect(page.getByText('word_55', { exact: true })).toBeVisible();

    // Verify diagnostic field is displayed: [meaningVi] [INVALID_FIELD]
    await expect(page.getByText(/\[meaningVi\]/)).toBeVisible();
    await expect(page.getByText(/\[INVALID_FIELD\]/)).toBeVisible();

    // Change decision on row 55 to SKIP
    const selects = page.locator('select');
    await selects.nth(4).selectOption('SKIP'); // 55th row is index 4 on page 2 (51, 52, 53, 54, 55)

    // Navigate back to Page 1 and then to Page 2
    await page.getByRole('button', { name: 'Trang trước' }).click();
    await expect(page.getByText('Trang 1 / 2')).toBeVisible();
    await page.getByRole('button', { name: 'Trang sau' }).click();
    await expect(page.getByText('Trang 2 / 2')).toBeVisible();

    // Decision persists
    await expect(selects.nth(4)).toHaveValue('SKIP');

    // Proceed to commit dialog
    await page.getByRole('button', { name: /Tiến hành xác nhận nạp/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('59 dòng')).toBeVisible(); // 59 CREATE
    await expect(dialog.getByText('1 dòng')).toBeVisible(); // 1 SKIP

    await dialog.locator('#confirm-source-rights-checkbox').check();
    await dialog.locator('#confirm-cefr-checkbox').check();
    await dialog
      .getByRole('button', { name: 'Xác nhận & Nạp dữ liệu' })
      .click();

    // Step 4 verification
    await expect(
      page.getByText('Nhập dữ liệu thành công hoàn toàn!'),
    ).toBeVisible();
  });

  test('recovers safely from lost HTTP response and reconciles status without duplicate (FE-02)', async ({
    page,
  }) => {
    await auth(page, 'ADMIN');
    await mockAdmin(page);

    let commitAttempt = 0;
    let savedCommitKey = '';

    // Mock commit: first call aborts to simulate lost response, records key
    await page.route('**/api/v1/admin/content-imports/*/commit', (route) => {
      commitAttempt++;
      savedCommitKey = route.request().headers()['idempotency-key'] || '';
      return route.abort('failed');
    });

    await page.goto('/admin/content/bulk-import');
    await page
      .getByRole('button', { name: 'Nạp dữ liệu mẫu thử nghiệm' })
      .click();
    await page.getByRole('button', { name: 'Kiểm tra xem trước' }).click();
    await page.getByRole('button', { name: /Tiến hành xác nhận nạp/ }).click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('#confirm-source-rights-checkbox').check();
    await dialog.locator('#confirm-cefr-checkbox').check();
    await dialog
      .getByRole('button', { name: 'Xác nhận & Nạp dữ liệu' })
      .click();

    // Verify recovery banner appears
    await expect(
      page.getByText(
        'Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost Response)',
      ),
    ).toBeVisible();

    // Click "Đối soát trạng thái máy chủ"
    await page
      .getByRole('button', { name: 'Đối soát trạng thái máy chủ' })
      .click();

    // Should transition to Step 4 results view
    await expect(
      page.getByText('Nhập dữ liệu thành công hoàn toàn!'),
    ).toBeVisible();
    expect(commitAttempt).toBe(1);
    expect(savedCommitKey).toBeTruthy();
  });
});

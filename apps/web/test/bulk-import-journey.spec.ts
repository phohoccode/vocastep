import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin } from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

test.describe('Bulk Content Studio Prototype — UX Journey & Licensing Review', () => {
  for (const width of [375, 768, 1280]) {
    test(`walks through all 5 prototype steps and resolves row error at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockAdmin(page);

      // Track any mutating server requests to guarantee prototype sends no real write commands
      const unexpectedMutations: string[] = [];
      page.on('request', (req) => {
        const method = req.method();
        const url = req.url();
        if (
          ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
          !url.includes('/auth/')
        ) {
          unexpectedMutations.push(`${method} ${url}`);
        }
      });

      // 1. Navigate to Content Studio and open Bulk Import prototype
      await page.goto('/admin/content');
      await expect(
        page.getByRole('link', { name: 'Nhập hàng loạt (Prototype)' }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'Nhập hàng loạt (Prototype)' }).click();

      await expect(page).toHaveURL('/admin/content/bulk-import');
      await expect(
        page.getByRole('heading', {
          name: /Nhập nội dung hàng loạt/i,
        }),
      ).toBeVisible();

      // Check Prototype Banner
      await expect(
        page.getByText('Môi trường thử nghiệm giao diện (Design Prototype)'),
      ).toBeVisible();
      await expect(page.getByText(/MOCK DATA/)).toBeVisible();

      // Check Stepper Navigation
      const nav = page.getByRole('navigation', {
        name: 'Các bước nhập hàng loạt',
      });
      await expect(nav).toBeVisible();
      await expect(nav.getByText('1. Nguồn & Chủ đề')).toBeVisible();
      await expect(nav.getByText('2. Staging & Lỗi ô')).toBeVisible();
      await expect(nav.getByText('3. Bản quyền & License')).toBeVisible();
      await expect(nav.getByText('4. Tiến trình xử lý lô')).toBeVisible();
      await expect(nav.getByText('5. Duyệt & Xuất bản')).toBeVisible();

      // 2. Step 1: Format selection & Mock dataset loading
      await expect(
        page.getByRole('button', { name: 'Bảng tính CSV (.csv)' }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Cấu trúc JSON (.json)' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Cấu trúc JSON (.json)' }).click();
      await page.getByRole('button', { name: 'Bảng tính CSV (.csv)' }).click();

      // Click "Nạp 10 dòng dữ liệu mẫu"
      await page
        .getByRole('button', { name: 'Nạp 10 dòng dữ liệu mẫu thử nghiệm' })
        .click();

      // 3. Step 2: Staging Preview, Filter Pills, and Inline Row Error Resolution
      await expect(
        page.getByRole('heading', { name: /Bước 2: Bảng xem trước dữ liệu thô/i }),
      ).toBeVisible();

      // Metrics badges
      await expect(page.getByText('Tổng: 10 dòng')).toBeVisible();
      await expect(page.getByText('4 Hợp lệ')).toBeVisible();
      await expect(page.getByText('2 Cảnh báo')).toBeVisible();
      await expect(page.getByText('4 Lỗi chặn nạp')).toBeVisible();

      // Filter by Error
      await page.getByRole('button', { name: 'Lỗi (4)' }).click();
      await expect(page.getByText('Từ vựng "banana" bị trùng lặp').first()).toBeVisible();
      await expect(
        page.getByText('Cấp độ C2 không tương thích với chủ đề mục tiêu A1'),
      ).toBeVisible();
      await expect(
        page.getByText('Nghĩa tiếng Việt không được để trống'),
      ).toBeVisible();

      // Test Inline Edit: Fix Row 5 (dog)
      const editButtons = page.getByRole('button', { name: 'Sửa dòng' });
      await editButtons.last().click();

      // Quick edit dialog should open
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/Sửa nhanh dữ liệu dòng/)).toBeVisible();

      // Fill in missing Vietnamese meaning
      const meaningInput = dialog.getByLabel('Nghĩa tiếng Việt *');
      await meaningInput.fill('con chó');
      await dialog
        .getByRole('button', { name: 'Lưu & Tự động kiểm tra lại' })
        .click();

      await expect(dialog).not.toBeVisible();

      // Row 5 error is resolved; reset filter to All
      await page.getByRole('button', { name: 'Tất cả (10)' }).click();
      await expect(page.getByText('5 Hợp lệ')).toBeVisible();

      // 4. Step 3: Provenance & Usage Rights
      await nav.getByText('3. Bản quyền & License').click();
      await expect(
        page.getByRole('heading', { name: /Bước 3: Nguồn gốc dữ liệu & Giấy phép/i }),
      ).toBeVisible();

      // Legal disclaimer is prominently visible
      await expect(
        page.getByText('Quy tắc bản quyền & trách nhiệm thẩm định'),
      ).toBeVisible();
      await expect(
        page.getByText('Có URL không có nghĩa là có quyền sử dụng'),
      ).toBeVisible();

      // Four provider cards
      await expect(page.getByText('Nguồn Từ điển (Dictionary)')).toBeVisible();
      await expect(page.getByText('Nguồn Hình ảnh (Image)')).toBeVisible();
      await expect(page.getByText('Audio Phòng thu (Studio)')).toBeVisible();
      await expect(page.getByText('Audio Tổng hợp TTS (AI Voice)')).toBeVisible();

      // Provenance table
      await expect(
        page.getByText('Bảng đối soát nguồn gốc & giấy phép'),
      ).toBeVisible();

      // 5. Step 4: Batch Progress Simulation
      await nav.getByText('4. Tiến trình xử lý lô').click();
      await expect(
        page.getByRole('heading', { name: /Bước 4: Tiến trình xử lý theo lô/i }),
      ).toBeVisible();

      // Pipeline stages visible
      await expect(page.getByText('Giai đoạn 1: Kiểm tra cú pháp')).toBeVisible();
      await expect(page.getByText('Giai đoạn 2: Lưu Staging DB')).toBeVisible();
      await expect(
        page.getByText('Giai đoạn 3: Sinh Media (TTS & Ảnh)'),
      ).toBeVisible();

      // Error items and simulated retry
      await expect(
        page.getByText('Phát hiện 2 mục bị gián đoạn trong quá trình sinh media'),
      ).toBeVisible();
      const retryBtn = page.getByRole('button', { name: 'Thử lại 2 mục lỗi' });
      await expect(retryBtn).toBeVisible();
      await retryBtn.click();

      // Verify completion message
      await expect(
        page.getByText('Đã khôi phục và hoàn tất 10/10 mục'),
      ).toBeVisible();

      // 6. Step 5: Media Review & Publication Gate
      await nav.getByText('5. Duyệt & Xuất bản').click();
      await expect(
        page.getByRole('heading', { name: /Bước 5: Thẩm duyệt Media/i }),
      ).toBeVisible();

      // Media cards gallery
      await expect(
        page.getByRole('heading', { name: /Phê duyệt hình ảnh & âm thanh/i }),
      ).toBeVisible();

      // Quality Gates Checklist
      await expect(
        page.getByText('Cổng kiểm tra xuất bản chủ đề (5 Quality Gates)'),
      ).toBeVisible();
      await expect(page.getByText('ĐỦ ĐIỀU KIỆN (5/5 MỤC ĐẠT)')).toBeVisible();

      // Final Publish Action (Demo confirmation dialog)
      const publishBtn = page.getByRole('button', {
        name: 'Xuất bản chủ đề (Demo Gate)',
      });
      await expect(publishBtn).toBeVisible();
      await publishBtn.click();

      const confirmDialog = page.getByRole('dialog');
      await expect(confirmDialog).toBeVisible();
      await expect(
        confirmDialog.getByText('Xác nhận xuất bản chủ đề (Demo)'),
      ).toBeVisible();
      await confirmDialog
        .getByRole('button', { name: 'Xác nhận xuất bản' })
        .click();
      await expect(
        confirmDialog.getByText('Mô phỏng thành công! Chủ đề chuyển sang trạng thái PUBLISHED.'),
      ).toBeVisible();

      // 7. Verify NO unmocked server writes were made
      expect(unexpectedMutations).toEqual([]);
    });
  }
});

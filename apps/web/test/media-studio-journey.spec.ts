import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, mediaFixture, mockAdmin } from './admin-fixtures';
import type { AdminMedia } from '../src/lib/admin-types';

async function setupMediaStudio(
  page: Page,
  extraMedia: AdminMedia[] = [],
) {
  await auth(page, 'ADMIN');
  const state = await mockAdmin(page);

  // Default diverse media items covering various search fields
  const sampleMedia: AdminMedia[] = [
    {
      ...mediaFixture('IMAGE'),
      id: 'media-apple-01',
      altText: 'Quả táo đỏ tươi trên nền trắng',
      source: 'Unsplash Photography',
      license: 'CC-BY-4.0',
      attribution: 'Photo by John Doe on Unsplash',
      status: 'DRAFT',
    },
    {
      ...mediaFixture('AUDIO'),
      id: 'media-audio-en-us',
      locale: 'en-US',
      accent: 'American General',
      source: 'Oxford Learner Audio',
      license: 'Educational License',
      attribution: 'Voice recorded by Oxford University Press',
      status: 'APPROVED',
      reviewedById: 'admin-1',
      reviewedAt: '2026-01-02T10:00:00.000Z',
    },
    {
      ...mediaFixture('AUDIO'),
      id: 'media-audio-en-gb',
      locale: 'en-GB',
      accent: 'British Received Pronunciation',
      source: 'Cambridge Audio Corpus',
      license: 'CC0-1.0',
      attribution: 'Public domain British pronunciation recording',
      status: 'DRAFT',
    },
    {
      ...mediaFixture('IMAGE'),
      id: 'media-banana-archive',
      altText: 'Nải chuối chín vàng tự nhiên',
      source: 'Wikimedia Commons',
      license: 'Public Domain',
      attribution: 'Image from Wikimedia Archive',
      status: 'ARCHIVED',
      rejectionReason: 'Hình ảnh chất lượng thấp, cần thay thế',
    },
    ...extraMedia,
  ];

  state.media = sampleMedia;

  await page.route('**/api/v1/admin/media-uploads/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/limits')) {
      return route.fulfill({
        json: envelope({
          imageBytes: 5242880,
          audioBytes: 26214400,
          imageTypes: ['image/png', 'image/jpeg', 'image/webp'],
          audioTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg'],
        }),
      });
    }
    if (path.endsWith('/intents') && route.request().method() === 'GET') {
      return route.fulfill({
        json: envelope([
          {
            id: 'session-sample-1',
            expiresAt: new Date(Date.now() + 300000).toISOString(),
            cancelled: false,
          },
        ]),
      });
    }
    if (path.endsWith('/cancel')) {
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: envelope([]) });
  });

  return state;
}

test.describe('Media Studio Journey — Compact Creation UX & Modals', () => {
  test('renders compact toolbar, opens metadata modal and toggles upload flow', async ({
    page,
  }) => {
    await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    // 1. Verify Compact Toolbar presence
    const toolbar = page.getByRole('region', { name: 'Thêm media & tải tệp' });
    await expect(toolbar).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: 'Tìm phiên upload cần dọn' }),
    ).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: 'Tạo metadata media' }),
    ).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: /Tải tệp ảnh \/ âm thanh/ }),
    ).toBeVisible();

    // 2. Click "Tạo metadata media" opens MediaCreateModal
    await toolbar.getByRole('button', { name: 'Tạo metadata media' }).click();
    const modal = page.getByRole('dialog', { name: 'Tạo metadata media' });
    await expect(modal).toBeVisible();
    await expect(modal.getByText('DRAFT · Chờ duyệt')).toBeVisible();

    // 3. Conditional fields for IMAGE vs AUDIO
    // Initially IMAGE is selected: alt text is visible, locale/accent are not
    await expect(modal.getByLabel('Mô tả ảnh (alt text)')).toBeVisible();
    await expect(modal.getByLabel('Locale audio')).toHaveCount(0);
    await expect(modal.getByLabel('Giọng đọc (Voice / Accent)')).toHaveCount(0);

    // Switch to AUDIO
    await modal.getByRole('button', { name: /AUDIO/ }).click();
    await expect(modal.getByLabel('Locale audio')).toBeVisible();
    await expect(modal.getByLabel('Giọng đọc (Voice / Accent)')).toBeVisible();
    await expect(modal.getByLabel('Mô tả ảnh (alt text)')).toHaveCount(0);

    // 4. Inline validation: URL must be valid HTTPS
    await modal.getByLabel('URL HTTPS công khai').fill('http://insecure.test/audio.mp3');
    await modal.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(
      modal.getByText('Dùng HTTPS không có thông tin đăng nhập, query hoặc fragment.'),
    ).toBeVisible();

    // 5. Unsaved changes confirmation on close
    await modal.getByRole('button', { name: 'Hủy' }).click();
    const confirmDialog = page.getByRole('dialog', { name: 'Bỏ các thay đổi chưa lưu?' });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Bỏ thay đổi & Đóng' }).click();
    await expect(modal).toHaveCount(0);

    // 6. Toggle upload panel
    const toggleUploadBtn = toolbar.getByRole('button', { name: /Tải tệp ảnh \/ âm thanh/ });
    await toggleUploadBtn.click();
    await expect(page.getByRole('form', { name: 'Upload media' })).toBeVisible();
    await expect(toggleUploadBtn).toContainText('Đóng tải tệp');
    await toggleUploadBtn.click();
    await expect(page.getByRole('form', { name: 'Upload media' })).toHaveCount(0);

    // 7. Cleanup modal
    await toolbar.getByRole('button', { name: 'Tìm phiên upload cần dọn' }).click();
    const cleanupModal = page.getByRole('dialog', { name: 'Tìm phiên upload cần dọn' });
    await expect(cleanupModal).toBeVisible();
    await expect(cleanupModal.getByText('session-sample-1')).toBeVisible();
    await cleanupModal.getByRole('button', { name: /Dọn phiên/ }).click();
    await expect(cleanupModal.getByText('Đã hủy và dọn phiên upload session-sample-1.')).toBeVisible();
    await cleanupModal.getByRole('button', { name: 'Đóng' }).first().click();
    await expect(cleanupModal).toHaveCount(0);
  });

  test('successfully creates external media metadata and displays feedback banner', async ({
    page,
  }) => {
    const state = await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    await page.getByRole('button', { name: 'Tạo metadata media' }).click();
    const modal = page.getByRole('dialog', { name: 'Tạo metadata media' });

    await modal.getByLabel('URL HTTPS công khai').fill('https://example.com/audio/lesson-01.mp3');
    await modal.getByRole('button', { name: /AUDIO/ }).click();
    await modal.getByLabel('Locale audio').fill('en-US');
    await modal.getByLabel('Giọng đọc (Voice / Accent)').fill('General American');
    await modal.getByLabel('Nguồn nội dung').fill('Custom Studio Production');
    await modal.getByLabel('Giấy phép sử dụng').fill('Proprietary Editorial');
    await modal.getByLabel('Thông tin ghi công').fill('VocaStep Editorial Team');

    await modal.getByRole('button', { name: 'Lưu bản nháp' }).click();

    // Modal closes
    await expect(modal).toHaveCount(0);

    // Success feedback banner is visible
    await expect(page.getByRole('status')).toContainText('thành công');

    // Verify API call was made to /media-assets
    expect(state.calls.some((c) => c.path === '/media-assets' && c.method === 'POST')).toBe(true);
  });
});

test.describe('Media Studio Journey — Multi-Field Media Search & Filters', () => {
  test('searches across ID, altText, locale, accent, source, license, and attribution', async ({
    page,
  }) => {
    await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    const searchInput = page.getByRole('searchbox', { name: 'Tìm kiếm media đa trường' });
    await expect(searchInput).toBeVisible();

    // 1. Search by ID prefix
    await searchInput.fill('media-apple');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('media-apple-01');

    // 2. Search by Alt Text (Image description)
    await searchInput.fill('táo đỏ tươi');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('Quả táo đỏ tươi trên nền trắng');

    // 3. Search by Audio Locale
    await searchInput.fill('en-GB');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('en-GB');

    // 4. Search by Accent (Voice)
    await searchInput.fill('Received Pronunciation');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('British Received Pronunciation');

    // 5. Search by Source
    await searchInput.fill('Oxford Learner');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('Oxford Learner Audio');

    // 6. Search by License
    await searchInput.fill('CC-BY-4.0');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('CC-BY-4.0');

    // 7. Search by Attribution (Credit)
    await searchInput.fill('Wikimedia Archive');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('Image from Wikimedia Archive');

    // 8. Clear search using inline X button
    await page.getByRole('button', { name: 'Xóa từ khóa tìm kiếm' }).click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('article')).toHaveCount(4);
  });

  test('combines search query with type and status filters and resets to page 1', async ({
    page,
  }) => {
    await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    const searchInput = page.getByRole('searchbox', { name: 'Tìm kiếm media đa trường' });

    // Filter by type AUDIO
    await page.locator('#media-filter-type').selectOption('AUDIO');
    await expect(page.locator('article')).toHaveCount(2);

    // Further filter by status APPROVED
    await page.locator('#media-filter-status').selectOption('APPROVED');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article')).toContainText('media-audio-en-us');

    // Search inside this subset
    await searchInput.fill('American');
    await expect(page.locator('article')).toHaveCount(1);

    // Active filter pills are visible
    await expect(page.getByText('Từ khóa: "American"')).toBeVisible();
    await expect(page.getByText('Loại: AUDIO')).toBeVisible();
    await expect(page.getByText('Trạng thái: APPROVED')).toBeVisible();

    // Reset all filters button
    await page.getByRole('button', { name: 'Xóa tất cả' }).click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('article')).toHaveCount(4);
  });

  test('displays dedicated empty state when search finds no matches', async ({
    page,
  }) => {
    await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    const searchInput = page.getByRole('searchbox', { name: 'Tìm kiếm media đa trường' });
    await searchInput.fill('NonexistentQuery123456');

    await expect(
      page.getByText('Không tìm thấy media phù hợp với bộ lọc hiện tại.'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Đặt lại tất cả bộ lọc' }),
    ).toBeVisible();

    // Clicking reset restores the list
    await page.getByRole('button', { name: 'Đặt lại tất cả bộ lọc' }).click();
    await expect(page.locator('article')).toHaveCount(4);
  });
});

test.describe('Media Studio Journey — Mobile Responsive & Overflow Audit', () => {
  for (const width of [320, 375, 390, 768, 1024, 1280]) {
    test(`zero horizontal overflow and readable card stacking at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });

      // Add item with extremely long strings to test wrapping
      const longItem: AdminMedia = {
        ...mediaFixture('IMAGE'),
        id: 'super-long-identifier-string-999999999999999999',
        publicUrl: 'https://storage.example.invalid/assets/deeply/nested/directory/structure/long-file-name-with-hash-value-1234567890abcdef.png',
        storageKey: 'vocastep-media/verified/very-long-storage-key-with-sha256-hash-representation-abcdef0123456789',
        altText: 'Bức ảnh có mô tả cực kỳ chi tiết nhằm kiểm tra khả năng xuống dòng tự nhiên mà không làm tràn khung màn hình trên thiết bị di động nhỏ.',
        source: 'Nguồn tài nguyên học liệu số trực tuyến được đăng ký bản quyền',
        attribution: 'Tác giả và nhóm biên tập viên nghiên cứu ngôn ngữ học ứng dụng phối hợp cùng đội ngũ phát triển VocaStep 2026',
        license: 'Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License',
        status: 'DRAFT',
      };

      await setupMediaStudio(page, [longItem]);
      await page.goto('/admin/content/media');

      // Verify no horizontal overflow across the whole document
      const isOverflowing = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(isOverflowing).toBe(false);

      // Verify long card is rendered and contains copy ID button
      const card = page.locator('article').filter({ hasText: longItem.id });
      await expect(card).toBeVisible();

      const copyBtn = card.getByRole('button', { name: /Sao chép ID/ });
      await expect(copyBtn).toBeVisible();

      // Verify search & filter inputs fit within width without overflow
      const searchBox = page.getByRole('searchbox', { name: 'Tìm kiếm media đa trường' });
      await expect(searchBox).toBeVisible();

      const fitsWithin = await page.evaluate(() => {
        const input = document.getElementById('media-search-input');
        if (!input) return false;
        const rect = input.getBoundingClientRect();
        return rect.right <= window.innerWidth;
      });
      expect(fitsWithin).toBe(true);
    });
  }
});

test.describe('Media Studio Journey — Review Workflow & Preserved Gates', () => {
  test('preserves human review gate and transitions to APPROVED or ARCHIVED', async ({
    page,
  }) => {
    const state = await setupMediaStudio(page);
    await page.goto('/admin/content/media');

    const draftCard = page.locator('article').filter({ hasText: 'media-apple-01' });
    await expect(draftCard.getByText('DRAFT · Bản nháp / chờ duyệt')).toBeVisible();

    // 1. Approve workflow
    await draftCard.getByRole('button', { name: 'Duyệt media media-apple-01' }).click();
    await expect(page.getByText(/Duyệt là xác nhận của con người/)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click();

    await expect(
      draftCard.getByText('APPROVED · Đã duyệt'),
    ).toBeVisible();

    // 2. Reject / Archive workflow with required reason
    const approvedCard = page.locator('article').filter({ hasText: 'media-audio-en-us' });
    await approvedCard.getByRole('button', { name: 'Từ chối / thu hồi media-audio-en-us' }).click();
    const rejectDialog = page.getByRole('dialog');
    await expect(rejectDialog.getByLabel('Lý do từ chối / thu hồi')).toBeVisible();

    await rejectDialog.getByLabel('Lý do từ chối / thu hồi').fill('Chất lượng âm thanh có tạp âm');
    await rejectDialog.getByRole('button', { name: 'Xác nhận' }).click();

    await expect(
      approvedCard.getByText('ARCHIVED · Lưu trữ / từ chối'),
    ).toBeVisible();
    expect(state.calls.some((c) => c.path.includes('/reject'))).toBe(true);
  });
});

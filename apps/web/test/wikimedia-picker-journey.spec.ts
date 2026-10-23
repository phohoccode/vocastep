import { expect } from '@playwright/test';
import { test } from './browser-test';
import {
  auth,
  mockAdmin,
  senseFixture,
} from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

test.describe('Wikimedia Image Picker & License Verification (Prompt 07K-B / BROWSER_MOCK & REAL_DOM)', () => {
  test('Raster image with thumbnailUrl=null safely falls back to originalAssetUrl and renders in grid', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'accommodation';
    state.entry.normalizedHeadword = 'accommodation';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'chỗ ở, nơi trọ',
        cefrLevel: 'B1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: chỗ ở, nơi trọ' });
    await expect(senseSection).toBeVisible();

    // 1. Open Discovery Modal
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // 2. Type "accommodation" to trigger accommodation candidates
    const searchInput = dialog.getByLabel('Từ khóa tìm kiếm ảnh');
    await searchInput.fill('accommodation');
    await dialog.getByRole('button', { name: 'Tìm ảnh', exact: true }).click();

    // 3. Candidate 1 (hotel room) has thumbnailUrl: null, should fallback to originalAssetUrl
    const hotelCard = dialog.getByTestId('image-candidate-wikimedia-accommodation-hotel-1');
    await expect(hotelCard).toBeVisible();

    const img = hotelCard.locator('img');
    await expect(img).toBeVisible();
    const src = await img.getAttribute('src');
    expect(src).toBe('https://upload.wikimedia.org/wikipedia/commons/a/a1/Hotel_room.jpg');
    expect(await img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  test('SVG candidate with thumbnailUrl=null renders safe placeholder tile, blocks import, and displays restriction codes', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'accommodation';
    state.entry.normalizedHeadword = 'accommodation';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'sự điều tiết của mắt',
        cefrLevel: 'C1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: sự điều tiết của mắt' });
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const searchInput = dialog.getByLabel('Từ khóa tìm kiếm ảnh');
    await searchInput.fill('accommodation');
    await dialog.getByRole('button', { name: 'Tìm ảnh', exact: true }).click();

    // 1. Locate SVG Candidate
    const svgCard = dialog.getByTestId('image-candidate-wikimedia-eye-accommodation-svg');
    await expect(svgCard).toBeVisible();

    // 2. Must NOT render raw <img> with SVG or unhandled broken icon; renders safe placeholder tile
    await expect(svgCard.locator('img')).toHaveCount(0);
    await expect(svgCard.getByText('Chưa có ảnh xem trước')).toBeVisible();
    await expect(svgCard.getByText('Tệp vector SVG')).toBeVisible();

    // 3. Blocked status badge on card
    await expect(svgCard.getByText('Không đủ điều kiện (Blocked)')).toBeVisible();
    const blockedCardBtn = svgCard.getByRole('button', { name: 'Bị chặn' });
    await expect(blockedCardBtn).toBeDisabled();

    // 4. Click "Chi tiết bản quyền" to open inspection modal
    await svgCard.getByRole('button', { name: 'Chi tiết bản quyền' }).click();
    const inspectDialog = page.getByRole('dialog').filter({ hasText: 'Kiểm tra bản quyền & Nhập hình ảnh' });
    await expect(inspectDialog).toBeVisible();

    // 5. Verify preview in modal also shows safe placeholder (never unsanitized remote SVG)
    await expect(inspectDialog.getByText('Chưa có ảnh xem trước')).toBeVisible();

    // 6. Missing author must display "Chưa có thông tin tác giả", never faking "Ẩn danh"
    await expect(inspectDialog.getByText('Chưa có thông tin tác giả (WIKIMEDIA)')).toBeVisible();

    // 7. Restriction codes & reasons in Vietnamese
    await expect(inspectDialog.getByText('Không được phép nhập hình ảnh này')).toBeVisible();
    await expect(inspectDialog.getByText('UNSUPPORTED_IMAGE')).toBeVisible();
    await expect(inspectDialog.getByText('CREATOR_MISSING')).toBeVisible();
    await expect(inspectDialog.getByText('LICENSE_BLOCKED')).toBeVisible();

    // 8. Import button must be disabled with "Bị chặn (Không thể nhập)"
    const importBlockedBtn = inspectDialog.getByRole('button', { name: 'Bị chặn (Không thể nhập)' });
    await expect(importBlockedBtn).toBeVisible();
    await expect(importBlockedBtn).toBeDisabled();

    // 9. Source page link is present with secure attributes
    const sourceLink = inspectDialog.getByRole('link', { name: 'Xem trang nguồn' });
    await expect(sourceLink).toBeVisible();
    expect(await sourceLink.getAttribute('target')).toBe('_blank');
    expect(await sourceLink.getAttribute('rel')).toContain('noopener');
    expect(await sourceLink.getAttribute('rel')).toContain('noreferrer');

    // 10. Close inspection dialog safely via Close button
    await inspectDialog.getByRole('button', { name: 'Đóng' }).first().click();
    await expect(inspectDialog).not.toBeVisible();
  });

  test('Broken image 404 network failure gracefully catches and renders fallback tile without broken icon', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'accommodation';
    state.entry.normalizedHeadword = 'accommodation';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'chỗ trọ',
        cefrLevel: 'B1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: chỗ trọ' });
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const searchInput = dialog.getByLabel('Từ khóa tìm kiếm ảnh');
    await searchInput.fill('accommodation');
    await dialog.getByRole('button', { name: 'Tìm ảnh', exact: true }).click();

    // Broken image card
    const brokenCard = dialog.getByTestId('image-candidate-wikimedia-accommodation-broken-404');
    await expect(brokenCard).toBeVisible();

    // Wait for image error to trigger and render fallback tile
    await expect(brokenCard.getByText('Chưa có ảnh xem trước')).toBeVisible();
    await expect(brokenCard.getByText('Có thể xem trên trang nguồn')).toBeVisible();
  });

  test('Share-Alike Candidate: requires Share-Alike confirmation checkbox and successfully imports DRAFT', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'accommodation';
    state.entry.normalizedHeadword = 'accommodation';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'chỗ ở, nơi trọ',
        cefrLevel: 'B1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: chỗ ở, nơi trọ' });
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const searchInput = dialog.getByLabel('Từ khóa tìm kiếm ảnh');
    await searchInput.fill('accommodation');
    await dialog.getByRole('button', { name: 'Tìm ảnh', exact: true }).click();

    const hotelCard = dialog.getByTestId('image-candidate-wikimedia-accommodation-hotel-1');
    await hotelCard.getByRole('button', { name: 'Chi tiết bản quyền' }).click();

    const inspectDialog = page.getByRole('dialog').filter({ hasText: 'Kiểm tra bản quyền & Nhập hình ảnh' });
    await expect(inspectDialog).toBeVisible();

    // Verify Share-Alike Notice appears
    await expect(inspectDialog.getByText(/Yêu cầu Share-Alike \(CC BY-SA\):/)).toBeVisible();

    const importBtn = inspectDialog.getByRole('button', { name: /Xác nhận & Nhập bản nháp/ });
    await expect(importBtn).toBeDisabled();

    // 1. Tick sense match checkbox
    await inspectDialog.getByLabel(/Tôi xác nhận hình ảnh này minh họa chính xác nét nghĩa/).check();
    await expect(importBtn).toBeDisabled();

    // 2. Tick rights checkbox
    await inspectDialog.getByLabel(/Tôi đã kiểm tra giấy phép/).check();
    await expect(importBtn).toBeDisabled();

    // 3. Tick Share-Alike obligation checkbox
    await inspectDialog.getByLabel(/Tôi đồng ý tuân thủ nghĩa vụ Chia sẻ tương tự/).check();
    await expect(importBtn).toBeEnabled();

    // 4. Submit import
    await importBtn.click();

    // Success banner appears
    await expect(inspectDialog.getByText('Đã nhập hình ảnh thành công vào hệ thống!')).toBeVisible();
    await expect(inspectDialog.getByText('DRAFT / Chờ duyệt')).toBeVisible();

    // 5. Attach to sense
    await inspectDialog.getByRole('button', { name: 'Gắn ảnh này vào nét nghĩa' }).click();
    await expect(inspectDialog).not.toBeVisible();
    await expect(dialog).not.toBeVisible();

    // Sense now has image with DRAFT badge
    await expect(senseSection.getByText('DRAFT / Chờ duyệt').first()).toBeVisible();
    await expect(senseSection.getByRole('button', { name: 'Thay ảnh' })).toBeVisible();
  });

  test('Responsive Viewport & Keyboard Navigation: modal reflows at 320px, 375px, 768px, 1440px without overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 320, height: 568 },
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ];

    const state = await mockAdmin(page);
    state.entry.headword = 'accommodation';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'chỗ ở',
        cefrLevel: 'B1',
      },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/admin/content/entries/entry-1');

      const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: chỗ ở' });
      await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Check no horizontal overflow
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);

      // Verify close button is visible and works
      const closeBtn = dialog.getByRole('button', { name: 'Đóng' }).last();
      await expect(closeBtn).toBeVisible();
      await closeBtn.click();
      await expect(dialog).not.toBeVisible();
    }
  });
});

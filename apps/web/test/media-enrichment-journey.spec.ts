import { expect } from '@playwright/test';
import { test } from './browser-test';
import {
  auth,
  mockAdmin,
  senseFixture,
} from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

test.describe('Admin Media Enrichment UX — Licensed Image Discovery & TTS Review (Stage 5 / MOCKED)', () => {
  test('Image Discovery Journey: auto-suggest sense keyword, polysemy warning, candidate preview, rights checklist, import DRAFT, and attach to sense', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    // Initial state: entry and sense have apple headword and no media
    state.entry.headword = 'apple';
    state.entry.normalizedHeadword = 'apple';
    state.entry.pronunciationAudioId = null;
    state.entry.pronunciationAudio = null;
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'quả táo',
        cefrLevel: 'A1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    // 1. Locate Sense Form and verify Image buttons: "Chọn ảnh từ thư viện", "Tìm ảnh minh họa", "Tải ảnh lên"
    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: quả táo' });
    await expect(senseSection).toBeVisible();

    const findImageBtn = senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' });
    await expect(findImageBtn).toBeVisible();

    // 2. Click "Tìm ảnh minh họa" -> opens AdminMediaPickerModal directly on the Discovery tab!
    await findImageBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Verify Discovery view is active
    await expect(dialog.getByText('Tìm ảnh minh họa cho nét nghĩa cụ thể')).toBeVisible();
    await expect(dialog.getByText('Cảnh báo đa nghĩa:')).toBeVisible();

    // Check pre-filled headword & sense context
    await expect(dialog.getByText('Từ khóa:')).toBeVisible();
    await expect(dialog.getByText('apple', { exact: true })).toBeVisible();

    // 3. Search results are automatically fetched or loaded
    const candidateCard = dialog.getByTestId('image-candidate-openverse-apple-fruit-1');
    await expect(candidateCard).toBeVisible();
    await expect(candidateCard.locator('span').filter({ hasText: 'CC0 / Public Domain' })).toBeVisible();

    // 4. Click candidate to open rights inspection dialog
    const inspectBtn = candidateCard.getByRole('button', { name: 'Chi tiết bản quyền' });
    await inspectBtn.click();

    // Rights inspection dialog opens
    const inspectDialog = page.getByRole('dialog').filter({ hasText: 'Kiểm tra bản quyền & Nhập hình ảnh' });
    await expect(inspectDialog).toBeVisible();
    await expect(inspectDialog.getByText('Creative Commons Zero (CC0 / Public Domain)').first()).toBeVisible();
    await expect(inspectDialog.getByText('Cam kết thẩm định quản trị viên')).toBeVisible();

    // 5. Checklist verification: Import button must be disabled until both checkboxes are ticked
    const importBtn = inspectDialog.getByRole('button', { name: /Xác nhận & Nhập bản nháp/ });
    await expect(importBtn).toBeDisabled();

    // Check sense match checkbox
    const senseCheckbox = inspectDialog.getByLabel(/Tôi xác nhận hình ảnh này minh họa chính xác nét nghĩa/);
    await senseCheckbox.check();
    await expect(importBtn).toBeDisabled();

    // Check rights confirmation checkbox
    const rightsCheckbox = inspectDialog.getByLabel(/Tôi đã kiểm tra giấy phép/);
    await rightsCheckbox.check();
    await expect(importBtn).toBeEnabled();

    // 6. Click Import button
    await importBtn.click();

    // Success state appears inside dialog with DRAFT status badge
    await expect(inspectDialog.getByText('Đã nhập hình ảnh thành công vào hệ thống!')).toBeVisible();
    await expect(inspectDialog.getByText('DRAFT / Chờ duyệt')).toBeVisible();

    // 7. Click "Gắn ảnh này vào nét nghĩa"
    const attachBtn = inspectDialog.getByRole('button', { name: 'Gắn ảnh này vào nét nghĩa' });
    await attachBtn.click();

    // Modals close, sense form displays the new attached image card
    await expect(inspectDialog).not.toBeVisible();
    await expect(dialog).not.toBeVisible();

    await expect(senseSection.getByText('DRAFT / Chờ duyệt').first()).toBeVisible();
    await expect(senseSection.getByRole('button', { name: 'Thay ảnh' })).toBeVisible();
    await expect(senseSection.getByRole('button', { name: 'Tìm ảnh khác' })).toBeVisible();
    await expect(senseSection.getByRole('button', { name: 'Bỏ liên kết' })).toBeVisible();
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();
  });

  test('TTS Audio Generation Journey: word locked, voice selection, synthesis, audition player, and attach to entry', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'apple';
    state.entry.normalizedHeadword = 'apple';
    state.entry.pronunciationAudioId = null;
    state.entry.pronunciationAudio = null;
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'quả táo',
        cefrLevel: 'A1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    // 1. Verify Entry audio field has "Tạo phát âm TTS" button
    const ttsBtn = page.getByRole('button', { name: 'Tạo phát âm TTS' });
    await expect(ttsBtn).toBeVisible();

    // 2. Click "Tạo phát âm TTS" -> opens picker directly on TTS tab
    await ttsBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await expect(dialog.getByText('Tạo âm thanh phát âm chuẩn bản ngữ (TTS)')).toBeVisible();
    await expect(dialog.getByText('Từ cần phát âm:')).toBeVisible();
    await expect(dialog.getByText('apple', { exact: true })).toBeVisible();

    // 3. Verify options: voice selection, speed buttons
    await expect(dialog.getByLabel('Nhà cung cấp giọng đọc:')).toBeVisible();
    await expect(dialog.getByLabel('Chuẩn ngôn ngữ / Giọng điệu:')).toBeVisible();
    await expect(dialog.getByLabel('Giọng đọc (Voice):')).toBeVisible();

    // Adjust speed to 0.9x
    const speed09Btn = dialog.getByRole('button', { name: /0.9x/ });
    await speed09Btn.click();

    // 4. Click "Tạo bản nghe thử (Synthesize Audio)"
    const synthBtn = dialog.getByRole('button', { name: 'Tạo bản nghe thử (Synthesize Audio)' });
    await expect(synthBtn).toBeVisible();
    await synthBtn.click();

    // 5. Audition player appears with DRAFT badge and voice info
    await expect(dialog.getByText('Đã tạo thành công bản thu cho “apple”')).toBeVisible();
    await expect(dialog.locator('span').filter({ hasText: 'Bản nháp (DRAFT)' })).toBeVisible();
    await expect(dialog.getByText('Nhấn để nghe thử phát âm')).toBeVisible();

    // 6. Click "Gắn audio này vào mục từ “apple”"
    const attachAudioBtn = dialog.getByRole('button', { name: /Gắn audio này vào mục từ/ });
    await attachAudioBtn.click();

    // Dialog closes, entry form updates with the new audio player
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('DRAFT / Chờ duyệt').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thay audio' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tạo TTS khác' })).toBeVisible();
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();
  });

  test('Polysemy & Blocked Candidates: ineligible image is blocked from import with clear reason', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    state.entry.headword = 'apple';
    state.entry.normalizedHeadword = 'apple';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'quả táo',
        cefrLevel: 'A1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: quả táo' });
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Type "bank" to trigger polysemy fixture
    const searchInput = dialog.getByLabel('Từ khóa tìm kiếm ảnh');
    await searchInput.fill('bank');
    await dialog.getByRole('button', { name: 'Tìm ảnh', exact: true }).click();

    // Blocked candidate appears with "Không đủ điều kiện (Blocked)" badge
    const blockedCard = dialog.getByTestId('image-candidate-restricted-bank-finance-4');
    await expect(blockedCard).toBeVisible();
    await expect(blockedCard.getByText('Không đủ điều kiện (Blocked)')).toBeVisible();

    // The card button for blocked candidate is "Bị chặn" and disabled
    const blockedBtn = blockedCard.getByRole('button', { name: 'Bị chặn' });
    await expect(blockedBtn).toBeDisabled();

    // Open inspection on blocked image to verify warning
    await blockedCard.getByRole('button', { name: 'Chi tiết bản quyền' }).click();
    const inspectDialog = page.getByRole('dialog').filter({ hasText: 'Kiểm tra bản quyền & Nhập hình ảnh' });
    await expect(inspectDialog.getByText('Không được phép nhập hình ảnh này')).toBeVisible();
    await expect(inspectDialog.getByRole('button', { name: /Xác nhận & Nhập bản nháp/ })).toHaveCount(0);
  });

  test('Responsive Layout: mobile 375px rendering with no horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const state = await mockAdmin(page);

    state.entry.headword = 'apple';
    state.entry.normalizedHeadword = 'apple';
    state.entry.senses = [
      {
        ...senseFixture(),
        id: 'sense-1',
        meaningVi: 'quả táo',
        cefrLevel: 'A1',
        imageMediaId: null,
        imageMedia: null,
      },
    ];

    await page.goto('/admin/content/entries/entry-1');

    // Open image discovery on mobile
    const senseSection = page.locator('section').filter({ hasText: 'Nghĩa: quả táo' });
    await senseSection.getByRole('button', { name: 'Tìm ảnh minh họa' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Verify modal does not cause document horizontal overflow
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);

    // Verify tabs are reachable on mobile
    await expect(dialog.getByRole('button', { name: 'Thư viện media' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Tìm ảnh minh họa (Discovery)' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Tải tệp mới lên' })).toBeVisible();
  });
});

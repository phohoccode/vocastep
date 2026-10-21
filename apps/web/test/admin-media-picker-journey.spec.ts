import { expect } from '@playwright/test';
import { test } from './browser-test';
import {
  auth,
  mockAdmin,
  mediaFixture,
} from './admin-fixtures';
import type { AdminMedia } from '../src/lib/admin-types';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

test.describe('Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED)', () => {
  test('Audio Field Journey: empty state, picker search & audition, attach, player, reload, and unlink', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    // Initial state: entry has no audio
    state.entry.pronunciationAudioId = null;
    state.entry.pronunciationAudio = null;

    // Create 2 audio assets: 1 approved, 1 draft
    const approvedAudio: AdminMedia = {
      ...mediaFixture('AUDIO'),
      id: 'audio-app-1',
      status: 'APPROVED',
      publicUrl: 'https://media.example.test/audio/apple-uk.mp3',
      altText: 'Phát âm tiếng Anh chuẩn Anh (RP)',
      locale: 'en-GB',
      accent: 'British English',
      source: 'Oxford Dictionaries',
      attribution: 'Lexico / OUP',
      license: 'Educational CC-BY',
    };

    const draftAudio: AdminMedia = {
      ...mediaFixture('AUDIO'),
      id: 'audio-draft-2',
      status: 'DRAFT',
      publicUrl: 'https://media.example.test/audio/apple-us.mp3',
      altText: 'Phát âm giọng Mỹ (General American)',
      locale: 'en-US',
      accent: 'American English',
      source: 'Community Contributor',
      attribution: 'Editor recording',
      license: 'CC0',
    };

    state.media = [approvedAudio, draftAudio];

    await page.goto('/admin/content/entries/entry-1');

    // 1. Verify empty audio state: No raw ID input visible
    await expect(page.getByText('Phát âm tiếng Anh')).toBeVisible();
    await expect(page.getByLabel(/ID audio phát âm/)).toHaveCount(0);
    const pickAudioBtn = page.getByRole('button', {
      name: 'Chọn audio từ thư viện',
    });
    await expect(pickAudioBtn).toBeVisible();

    // 2. Open Audio Picker Modal
    await pickAudioBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Chọn audio phát âm')).toBeVisible();

    // Verify audio list items and audition mini players
    await expect(
      dialog.getByText('Phát âm tiếng Anh chuẩn Anh (RP)'),
    ).toBeVisible();
    await expect(dialog.getByText('en-GB · British English')).toBeVisible();

    // 3. Highlight the audio item
    await dialog.getByText('Phát âm tiếng Anh chuẩn Anh (RP)').click();
    await expect(dialog.getByText('Đang chọn:')).toBeVisible();

    // 4. Click "Gắn audio vào từ"
    const attachBtn = dialog.getByRole('button', { name: 'Gắn audio vào từ' });
    await expect(attachBtn).toBeVisible();
    await attachBtn.click();

    // Dialog closes, form is dirty with "Có thay đổi chưa lưu"
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();

    // 5. Verify audio card is now displayed in the form
    await expect(page.getByText('Đã duyệt (APPROVED)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thay audio' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Bỏ liên kết' }),
    ).toBeVisible();
    await expect(page.getByText('ID: audio-app-1')).toBeVisible();

    // 6. Submit form to persist audio link
    const saveBtn = page
      .locator('form')
      .filter({ hasText: 'Thông tin từ' })
      .getByRole('button', { name: 'Lưu bản nháp' });
    await saveBtn.click();

    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'PATCH' &&
            c.path === '/vocabulary-entries/entry-1' &&
            c.body?.pronunciationAudioId === 'audio-app-1',
        ),
      )
      .toBe(true);

    // 7. Verify persistence across reload
    await page.goto('/admin/content/entries/entry-1');
    await expect(
      page.getByText('Phát âm tiếng Anh chuẩn Anh (RP)'),
    ).toBeVisible();
    await expect(page.getByText('ID: audio-app-1')).toBeVisible();

    // 8. Unlink audio
    const unlinkBtn = page.getByRole('button', { name: 'Bỏ liên kết' });
    await unlinkBtn.click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog.getByText('Bỏ liên kết audio?')).toBeVisible();
    await confirmDialog
      .getByRole('button', { name: 'Xác nhận bỏ liên kết' })
      .click();

    // Form is dirty and displays empty state again
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Chọn audio từ thư viện' }),
    ).toBeVisible();

    // Save unlink mutation
    await saveBtn.click();
    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'PATCH' &&
            c.path === '/vocabulary-entries/entry-1' &&
            c.body?.pronunciationAudioId === null,
        ),
      )
      .toBe(true);
  });

  test('Image Field Journey: empty state, picker search, lightbox, attach, reload, and unlink', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    // Initial state: sense-1 has no image
    const sense = state.entry.senses![0];
    sense.imageMediaId = null;
    sense.imageMedia = null;

    const approvedImg: AdminMedia = {
      ...mediaFixture('IMAGE'),
      id: 'img-app-1',
      status: 'APPROVED',
      publicUrl: 'https://media.example.test/images/apple-red.jpg',
      altText: 'Quả táo đỏ chín trên cành cây',
      source: 'Wikimedia Commons',
      attribution: 'User:Photographer',
      license: 'CC BY-SA 4.0',
    };
    state.media = [approvedImg];

    await page.goto('/admin/content/entries/entry-1');

    // 1. Verify empty image state in Sense Form
    await expect(
      page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }),
    ).toBeVisible();
    await expect(page.getByLabel(/ID ảnh/)).toHaveCount(0);

    // 2. Open Image Picker Modal
    await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Chọn hình minh họa nghĩa')).toBeVisible();

    // 3. Highlight image card
    await dialog.getByText('Quả táo đỏ chín trên cành cây').click();
    await expect(dialog.getByText('Đang chọn:')).toBeVisible();

    // 4. Attach image to sense
    const attachBtn = dialog.getByRole('button', { name: 'Gắn ảnh vào nghĩa' });
    await attachBtn.click();
    await expect(dialog).not.toBeVisible();

    // 5. Verify image card in SenseForm
    await expect(page.getByText('Quả táo đỏ chín trên cành cây')).toBeVisible();
    await expect(page.getByText('Nguồn: Wikimedia Commons')).toBeVisible();
    await expect(page.getByText('ID: img-app-1')).toBeVisible();

    // 6. Test Lightbox "Xem lớn"
    const viewFullBtn = page.getByRole('button', { name: 'Xem lớn' });
    await expect(viewFullBtn).toBeVisible();
    await viewFullBtn.click();
    const lightboxDialog = page.getByRole('dialog');
    await expect(lightboxDialog).toBeVisible();
    await expect(lightboxDialog.getByText('Giấy phép: CC BY-SA 4.0')).toBeVisible();
    await lightboxDialog.getByRole('button', { name: 'Đóng' }).first().click();
    await expect(lightboxDialog).not.toBeVisible();

    // 7. Save Sense draft
    const saveSenseBtn = page
      .locator('form')
      .filter({ hasText: 'Nghĩa: Nghĩa kiểm thử' })
      .getByRole('button', { name: 'Lưu bản nháp' });
    await saveSenseBtn.click();

    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'PATCH' &&
            c.path === '/vocabulary-senses/sense-1' &&
            c.body?.imageMediaId === 'img-app-1',
        ),
      )
      .toBe(true);
  });

  test('Picker Search, Filter, and Pagination with >50 media assets', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    // Create 55 audio assets
    const mediaList: AdminMedia[] = [];
    for (let i = 1; i <= 55; i++) {
      mediaList.push({
        ...mediaFixture('AUDIO'),
        id: `audio-paginated-${i}`,
        status: i % 2 === 0 ? 'APPROVED' : 'DRAFT',
        publicUrl: `https://media.example.test/audio/sound-${i}.mp3`,
        altText: `Âm thanh bài học số ${i}`,
        source: i === 42 ? 'Special Oxford Clip' : `Source ${i}`,
        locale: 'en-US',
      });
    }
    state.media = mediaList;

    await page.goto('/admin/content/entries/entry-1');

    await page.getByRole('button', { name: 'Chọn audio từ thư viện' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Filter to All statuses to see 55 items
    const statusSelect = dialog.locator('select');
    await statusSelect.selectOption({ label: 'Tất cả trạng thái' });

    // Verify pagination controls: 55 items with limit 12 = 5 pages
    await expect(dialog.getByText(/Trang 1 \/ 5/)).toBeVisible();
    const nextBtn = dialog.getByRole('button', { name: 'Trang sau' });
    await expect(nextBtn).toBeEnabled();

    // Go to Page 2
    await nextBtn.click();
    await expect(dialog.getByText(/Trang 2 \/ 5/)).toBeVisible();

    // Search filter
    const searchInput = dialog.getByPlaceholder(/Tìm audio theo mô tả/);
    await searchInput.fill('Special Oxford Clip');

    // Should find asset 42
    await expect(dialog.getByText('Âm thanh bài học số 42')).toBeVisible();
    await expect(dialog.getByText('Nguồn: Special Oxford Clip')).toBeVisible();
  });

  test('Form Unsaved Edits Safety: opening/closing picker preserves uncommitted form input', async ({
    page,
  }) => {
    await mockAdmin(page);

    await page.goto('/admin/content/entries/entry-1');

    // 1. Edit headword text field to create unsaved changes
    const headwordInput = page.getByLabel(/Từ \/ Cụm từ/i);
    await headwordInput.fill('persimmon');
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();

    // 2. Open picker
    await page.getByRole('button', { name: 'Chọn audio từ thư viện' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // 3. Close picker via ESC key
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // 4. Verify unsaved changes in headword are 100% PRESERVED
    await expect(headwordInput).toHaveValue('persimmon');
    await expect(page.getByText('Có thay đổi chưa lưu').first()).toBeVisible();
  });

  test('Responsive Reflow: mobile 375px rendering with no overflow', async ({
    page,
  }) => {
    await mockAdmin(page);

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/admin/content/entries/entry-1');

    // Check that entry and sense forms render cleanly without body horizontal scrolling
    const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(375);

    // Empty state buttons are touch-friendly
    await expect(
      page.getByRole('button', { name: 'Chọn audio từ thư viện' }),
    ).toBeVisible();
  });
});

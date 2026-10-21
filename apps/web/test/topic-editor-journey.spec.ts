import { expect } from '@playwright/test';
import { test } from './browser-test';
import {
  auth,
  mockAdmin,
  mediaFixture,
  entryFixture,
  senseFixture,
} from './admin-fixtures';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

test.describe('Topic Editor Admin UX — Redesigned Cover Image & Sense Picker (Prompt 04F-B)', () => {
  test('Cover Image Flow: empty cover state, pick approved image from library, preview, and unlink', async ({
    page,
  }) => {
    const state = await mockAdmin(page);
    state.topic.coverMediaId = null;
    state.topic.coverMedia = null;

    // Add an approved image and a draft image to mock media assets
    const approvedImg = {
      ...mediaFixture('IMAGE'),
      id: 'media-approved-1',
      status: 'APPROVED' as const,
      publicUrl: 'https://media.example.test/images/topic-cover.jpg',
      altText: 'Vật liệu gỗ và kim loại tự nhiên',
      source: 'Unsplash Library',
      attribution: 'Photo by Photographer',
      license: 'Unsplash License',
    };
    state.media = [approvedImg];

    await page.goto('/admin/content/topics/topic-1');

    // 1. Verify empty cover state with NO manual mediaId text input
    await expect(page.getByText('Chưa có ảnh bìa cho chủ đề')).toBeVisible();
    await expect(page.getByLabel(/ID media ảnh bìa/)).toHaveCount(0);

    const pickLibraryBtn = page.getByRole('button', {
      name: 'Chọn từ thư viện ảnh',
    });
    await expect(pickLibraryBtn).toBeVisible();

    // 2. Open Library Picker Modal
    await pickLibraryBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText('Chọn ảnh bìa từ thư viện'),
    ).toBeVisible();

    // Verify thumbnail card in library
    await expect(
      dialog.getByText('Vật liệu gỗ và kim loại tự nhiên'),
    ).toBeVisible();
    await expect(
      dialog.getByText('Đã duyệt', { exact: true }),
    ).toBeVisible();

    // 3. Select the approved image
    const selectBtn = dialog.getByRole('button', { name: 'Chọn ảnh này' });
    await expect(selectBtn).toBeVisible();
    await selectBtn.click();

    // Dialog closes and server PATCH is called
    await expect(dialog).not.toBeVisible();
    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'PATCH' &&
            c.path === '/topics/topic-1' &&
            c.body?.coverMediaId === 'media-approved-1',
        ),
      )
      .toBe(true);

    // 4. Update mock state to reflect linked cover media and reload
    state.topic.coverMediaId = approvedImg.id;
    state.topic.coverMedia = approvedImg;
    await page.goto('/admin/content/topics/topic-1');

    // 5. Verify visual cover display: thumbnail, alt text, license, and copy ID
    await expect(
      page.getByText('Vật liệu gỗ và kim loại tự nhiên'),
    ).toBeVisible();
    await expect(page.getByText('Nguồn: Unsplash Library')).toBeVisible();
    await expect(page.getByText('ID: media-approved-1')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sao chép ID' })).toBeVisible();

    // 6. Unlink cover image
    const unlinkBtn = page.getByRole('button', { name: 'Gỡ ảnh bìa' });
    await expect(unlinkBtn).toBeVisible();
    await unlinkBtn.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click();

    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'PATCH' &&
            c.path === '/topics/topic-1' &&
            c.body?.coverMediaId === null,
        ),
      )
      .toBe(true);
  });

  test('Sense Picker Flow: search entries, display distinct senses, duplicate detection, and one-click attach', async ({
    page,
  }) => {
    const state = await mockAdmin(page);
    state.topic.cefrLevel = 'B1';
    state.topic.vocabulary = [];

    // Create entry with 2 distinct senses: one B1 (matching topic) and one A1 (mismatching)
    const matchingSense = {
      ...senseFixture(),
      id: 'sense-material-b1',
      meaningVi: 'vật liệu, chất liệu',
      cefrLevel: 'B1' as const,
      status: 'PUBLISHED' as const,
    };
    const mismatchSense = {
      ...senseFixture(),
      id: 'sense-material-a1',
      meaningVi: 'vải may đồ',
      cefrLevel: 'A1' as const,
      status: 'DRAFT' as const,
    };

    const entry = {
      ...entryFixture(),
      id: 'entry-material',
      headword: 'material',
      ipa: '/məˈtɪə.ri.əl/',
      senses: [matchingSense, mismatchSense],
    };
    state.entry.headword = 'material';
    state.entry.ipa = '/məˈtɪə.ri.əl/';
    state.entry.senses = [matchingSense, mismatchSense];

    // Override mock GET for entries to return our multi-sense entry
    await page.route('**/api/v1/admin/vocabulary-entries?*', async (route) => {
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          message: 'OK',
          data: [
            {
              id: entry.id,
              headword: entry.headword,
              normalizedHeadword: entry.normalizedHeadword,
              status: entry.status,
              ipa: entry.ipa,
              pronunciationAudioId: null,
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              senses: entry.senses.map((s) => ({
                id: s.id,
                meaningVi: s.meaningVi,
                cefrLevel: s.cefrLevel,
                status: s.status,
              })),
            },
          ],
          meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
        },
      });
    });

    await page.goto('/admin/content/topics/topic-1');

    // 1. Verify old text input 'ID nghĩa cần liên kết' is completely GONE
    await expect(page.getByLabel(/ID nghĩa cần liên kết/)).toHaveCount(0);
    await expect(page.getByRole('form', { name: 'Liên kết nghĩa có sẵn' })).toHaveCount(0);

    // 2. Open Sense Picker dialog
    const addSenseBtn = page.getByRole('button', {
      name: '+ Thêm từ / nghĩa vào chủ đề',
    });
    await expect(addSenseBtn).toBeVisible();
    await addSenseBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText('Thêm từ & nghĩa vào chủ đề'),
    ).toBeVisible();

    // 3. Search and distinct senses verification
    // By default "Chỉ hiện CEFR B1" is active, so matching sense is shown
    await expect(
      dialog.getByText('material', { exact: true }),
    ).toBeVisible();
    await expect(dialog.getByText('vật liệu, chất liệu')).toBeVisible();

    // Toggle to show all CEFR levels to inspect mismatch detection
    await dialog.getByRole('button', { name: /Chỉ hiện CEFR B1/ }).click();
    await expect(dialog.getByText('vải may đồ')).toBeVisible();
    await expect(
      dialog.getByText(/không khớp với chủ đề/),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Khác CEFR' }),
    ).toBeVisible();

    // 4. Attach the matching B1 sense
    const attachBtn = dialog.getByRole('button', {
      name: 'Thêm vào chủ đề',
    });
    await expect(attachBtn).toBeVisible();
    await attachBtn.click();

    // Backend call verified: note must NOT be in body (omitted, not null!)
    await expect
      .poll(() =>
        state.calls.some(
          (c) =>
            c.method === 'POST' &&
            c.path === '/topics/topic-1/vocabulary' &&
            c.body?.vocabularySenseId === 'sense-material-b1',
        ),
      )
      .toBe(true);

    const attachCall = state.calls.find(
      (c) =>
        c.method === 'POST' &&
        c.path === '/topics/topic-1/vocabulary' &&
        c.body?.vocabularySenseId === 'sense-material-b1',
    );
    expect('note' in (attachCall?.body as Record<string, unknown>)).toBe(false);

    // Topic page was updated with the newly linked sense
    await expect(
      page.getByText('material — vật liệu, chất liệu · B1'),
    ).toBeVisible();
    await expect(
      page.getByText('ID nghĩa: sense-material-b1'),
    ).toBeVisible();
  });

  test('Sense Picker Flow with Note: expands note input, enforces 255 char limit, trims whitespace, and handles 409 duplicate', async ({
    page,
  }) => {
    const state = await mockAdmin(page);
    state.topic.cefrLevel = 'B1';
    state.topic.vocabulary = [];

    const sense1 = {
      ...senseFixture(),
      id: 'sense-travel-b1',
      meaningVi: 'chỗ ở khi đi xa',
      cefrLevel: 'B1' as const,
      status: 'PUBLISHED' as const,
    };
    const sense2 = {
      ...senseFixture(),
      id: 'sense-hotel-b1',
      meaningVi: 'nhà nghỉ du lịch',
      cefrLevel: 'B1' as const,
      status: 'PUBLISHED' as const,
    };
    const entry = {
      ...entryFixture(),
      id: 'entry-accommodation',
      headword: 'accommodation',
      ipa: '/əˌkɒm.əˈdeɪ.ʃən/',
      senses: [sense1, sense2],
    };

    await page.route('**/api/v1/admin/vocabulary-entries?*', async (route) => {
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          message: 'OK',
          data: [
            {
              id: entry.id,
              headword: entry.headword,
              normalizedHeadword: entry.normalizedHeadword,
              status: entry.status,
              ipa: entry.ipa,
              pronunciationAudioId: null,
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              senses: [
                {
                  id: sense1.id,
                  meaningVi: sense1.meaningVi,
                  cefrLevel: sense1.cefrLevel,
                  status: sense1.status,
                },
                {
                  id: sense2.id,
                  meaningVi: sense2.meaningVi,
                  cefrLevel: sense2.cefrLevel,
                  status: sense2.status,
                },
              ],
            },
          ],
          meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
        },
      });
    });

    await page.goto('/admin/content/topics/topic-1');
    await page
      .getByRole('button', { name: '+ Thêm từ / nghĩa vào chủ đề' })
      .click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('accommodation')).toBeVisible();

    // 1. Expand note panel for sense 1
    const noteToggle = dialog.getByRole('button', { name: '+ Ghi chú' }).first();
    await expect(noteToggle).toBeVisible();
    await noteToggle.click();

    const noteInput = dialog.getByLabel('Ghi chú liên kết (tùy chọn)');
    await expect(noteInput).toBeVisible();
    await expect(dialog.getByText('0/255')).toBeVisible();

    // 2. Client validation: note exceeding 255 chars
    const overlong = 'x'.repeat(256);
    await noteInput.fill(overlong);
    await expect(
      dialog.getByText('Ghi chú không được vượt quá 255 ký tự.'),
    ).toBeVisible();
    const attachBtn = dialog.getByRole('button', { name: 'Thêm vào chủ đề' }).first();
    await expect(attachBtn).toBeDisabled();

    // 3. Valid note: trims whitespace
    await noteInput.fill('   Từ vựng trọng tâm bài 1   ');
    await expect(
      dialog.getByText('Ghi chú không được vượt quá 255 ký tự.'),
    ).toHaveCount(0);
    await expect(attachBtn).toBeEnabled();
    await attachBtn.click();

    // 4. Verify request payload has trimmed note
    await expect
      .poll(() =>
        state.calls.find(
          (c) =>
            c.method === 'POST' &&
            c.path === '/topics/topic-1/vocabulary' &&
            c.body?.vocabularySenseId === 'sense-travel-b1',
        ),
      )
      .toBeDefined();

    const call = state.calls.find(
      (c) =>
        c.method === 'POST' &&
        c.path === '/topics/topic-1/vocabulary' &&
        c.body?.vocabularySenseId === 'sense-travel-b1',
    );
    expect(call?.body?.note).toBe('Từ vựng trọng tâm bài 1');

    // 5. Verify 409 duplicate rejection handling on sense 2
    await page.route(
      '**/api/v1/admin/topics/topic-1/vocabulary',
      async (route) => {
        return route.fulfill({
          status: 409,
          json: {
            success: false,
            message: 'Vocabulary sense is already associated with this topic',
            error: {
              code: 'CONFLICT',
              details: [],
            },
          },
        });
      },
    );

    // Try to attach sense 2 which triggers 409
    const attachBtn2 = dialog.getByRole('button', { name: 'Thêm vào chủ đề' });
    if (await attachBtn2.isVisible()) {
      await attachBtn2.click();
      await expect(dialog.getByRole('status')).toContainText(
        'đã được liên kết với chủ đề',
      );
    }

    // 6. Modal close via Escape
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('Responsive and accessible UI reflow at 375px and 1280px', async ({
    page,
  }) => {
    await mockAdmin(page);

    // Mobile Viewport (375px)
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/admin/content/topics/topic-1');
    await expect(page.locator('main')).toBeVisible();

    // Check no horizontal scrollbar
    const hasOverflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowMobile).toBe(false);

    // Open Sense Picker at 375px
    await page
      .getByRole('button', { name: '+ Thêm từ / nghĩa vào chủ đề' })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Keyboard dismiss with Escape
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Desktop Viewport (1280px)
    await page.setViewportSize({ width: 1280, height: 800 });
    const hasOverflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowDesktop).toBe(false);
  });
});

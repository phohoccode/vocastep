import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, mockAdmin, envelope } from './admin-fixtures';
import type { AdminTopic, AdminMedia, AdminEntry } from '../src/lib/admin-types';
import type {
  AutoMediaPlanResponse,
  AutoMediaRunSummary,
  AutoMediaItem,
} from '../src/lib/topic-auto-media-contracts';

test.beforeEach(async ({ page }) => auth(page, 'ADMIN'));

const ARTIFACTS_DIR = 'C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2';

test.describe('Admin Topic Auto Media Enrichment — E2E Real Browser Journey (07Q-B)', () => {
  test('Full Journey: Coverage Plan, Run Execution, Candidate Approval, Explicit Attach, and Published Guard', async ({
    page,
  }) => {
    const state = await mockAdmin(page);

    const time = '2026-01-01T00:00:00.000Z';
    const entryAcc: AdminEntry = {
      id: 'entry-acc',
      headword: 'accommodation',
      normalizedHeadword: 'accommodation',
      status: 'DRAFT',
      ipa: '/əˌkɒm.əˈdeɪ.ʃən/',
      pronunciationAudioId: null,
      pronunciationAudio: null,
      createdAt: time,
      updatedAt: time,
    };
    const entryHot: AdminEntry = {
      id: 'entry-hot',
      headword: 'hotel',
      normalizedHeadword: 'hotel',
      status: 'DRAFT',
      ipa: '/həʊˈtel/',
      pronunciationAudioId: null,
      pronunciationAudio: null,
      createdAt: time,
      updatedAt: time,
    };
    const oldMedia: AdminMedia = {
      id: 'media-old-img',
      type: 'IMAGE',
      status: 'APPROVED',
      publicUrl: 'https://images.example.com/old.jpg',
      storageKey: null,
      mimeType: 'image/jpeg',
      altText: 'Old photo',
      locale: null,
      accent: null,
      source: 'Old source',
      attribution: 'Old author',
      license: 'CC_BY',
      reviewedById: 'admin-1',
      reviewedAt: time,
      rejectionReason: null,
      createdAt: time,
      updatedAt: time,
    };

    // Setup Topic with 5 linked senses across 4 entries
    const sampleTopic: AdminTopic = {
      ...state.topic,
      id: 'topic-1',
      title: 'Travel & Accommodation',
      slug: 'travel-and-accommodation',
      cefrLevel: 'B1',
      status: 'DRAFT',
      vocabulary: [
        {
          topicId: 'topic-1',
          vocabularySenseId: 'sense-acc-1',
          displayOrder: 1,
          note: 'Chỗ ở chính',
          vocabularySense: {
            id: 'sense-acc-1',
            entryId: 'entry-acc',
            meaningVi: 'chỗ ở, phòng nghỉ',
            cefrLevel: 'B1',
            status: 'DRAFT',
            definitionEn: null,
            partOfSpeech: null,
            exampleSentence: null,
            exampleTranslationVi: null,
            imageMediaId: null,
            imageMedia: null,
            entry: entryAcc,
            createdAt: time,
            updatedAt: time,
          },
        },
        {
          topicId: 'topic-1',
          vocabularySenseId: 'sense-acc-2',
          displayOrder: 2,
          note: 'Sự điều chỉnh',
          vocabularySense: {
            id: 'sense-acc-2',
            entryId: 'entry-acc',
            meaningVi: 'sự dàn xếp, thích nghi',
            cefrLevel: 'B1',
            status: 'DRAFT',
            definitionEn: null,
            partOfSpeech: null,
            exampleSentence: null,
            exampleTranslationVi: null,
            imageMediaId: 'media-old-img',
            imageMedia: oldMedia,
            entry: entryAcc,
            createdAt: time,
            updatedAt: time,
          },
        },
        {
          topicId: 'topic-1',
          vocabularySenseId: 'sense-hot-1',
          displayOrder: 3,
          note: 'Khách sạn',
          vocabularySense: {
            id: 'sense-hot-1',
            entryId: 'entry-hot',
            meaningVi: 'khách sạn du lịch',
            cefrLevel: 'B1',
            status: 'DRAFT',
            definitionEn: null,
            partOfSpeech: null,
            exampleSentence: null,
            exampleTranslationVi: null,
            imageMediaId: null,
            imageMedia: null,
            entry: entryHot,
            createdAt: time,
            updatedAt: time,
          },
        },
      ],
    };

    state.topic = sampleTopic;

    // Mock Plan API
    const mockPlan: AutoMediaPlanResponse = {
      revision: 'revision_hash_64_test_hex_1234567890abcdef1234567890abcdef12345678',
      counts: {
        linkedSenses: 3,
        distinctEntries: 2,
        alreadyPlayable: 0,
        missingImage: 2,
        missingAudio: 2,
        reusableImage: 1,
        reusableAudio: 1,
        needsReview: 1,
        blocked: 0,
        ineligible: 0,
      },
      items: [],
      meta: { page: 1, limit: 20, total: 3, totalPages: 1 },
    };

    // Mock Run Summary
    let currentRun: AutoMediaRunSummary = {
      id: 'run-stage7-07q-101',
      topicId: 'topic-1',
      status: 'PENDING',
      modes: ['REUSE', 'IMAGE_SEARCH'],
      revision: mockPlan.revision,
      counts: {
        total: 4,
        processed: 0,
        succeeded: 0,
        failed: 0,
        skipped: 0,
        attached: 0,
        pending: 4,
      },
      createdAt: '2026-10-23T05:00:00.000Z',
      updatedAt: '2026-10-23T05:00:00.000Z',
    };

    // Mock Run Items & Candidates
    const runItems: AutoMediaItem[] = [
      {
        id: 'item-img-acc-1',
        runId: currentRun.id,
        type: 'IMAGE',
        targetId: 'sense-acc-1',
        entryId: 'entry-acc',
        senseId: 'sense-acc-1',
        headword: 'accommodation',
        meaningVi: 'chỗ ở, phòng nghỉ',
        revision: mockPlan.revision,
        eligible: true,
        missing: true,
        status: 'SUCCEEDED',
        candidates: [
          {
            type: 'IMAGE',
            mediaAssetId: 'media-lib-hotel-1',
            previewUrl: 'https://images.example.com/accommodation.jpg',
            provider: 'LIBRARY',
            license: 'CC_BY_SA',
            attribution: 'Wikimedia Contributor',
            rightsStatus: 'ELIGIBLE',
            reviewStatus: 'APPROVED',
          },
        ],
      },
      {
        id: 'item-aud-acc',
        runId: currentRun.id,
        type: 'AUDIO',
        targetId: 'entry-acc',
        entryId: 'entry-acc',
        senseId: null,
        headword: 'accommodation',
        meaningVi: null,
        revision: mockPlan.revision,
        eligible: true,
        missing: true,
        status: 'SUCCEEDED',
        candidates: [
          {
            type: 'AUDIO',
            mediaAssetId: 'media-tts-draft-1',
            previewUrl: 'https://audio.example.com/accommodation.mp3',
            provider: 'GOOGLE_TTS',
            license: 'PROPRIETARY_INTERNAL',
            attribution: 'Google Cloud TTS',
            rightsStatus: 'ELIGIBLE',
            reviewStatus: 'DRAFT',
          },
        ],
      },
      {
        id: 'item-img-acc-2',
        runId: currentRun.id,
        type: 'IMAGE',
        targetId: 'sense-acc-2',
        entryId: 'entry-acc',
        senseId: 'sense-acc-2',
        headword: 'accommodation',
        meaningVi: 'sự dàn xếp, thích nghi',
        revision: mockPlan.revision,
        eligible: true,
        missing: false,
        existingMediaId: 'media-old-img',
        existingMediaUrl: 'https://images.example.com/old.jpg',
        status: 'SUCCEEDED',
        candidates: [
          {
            type: 'IMAGE',
            mediaAssetId: 'media-lib-adapt-1',
            previewUrl: 'https://images.example.com/adapt.jpg',
            provider: 'WIKIMEDIA',
            license: 'CC_BY',
            attribution: 'Commons Photographer',
            rightsStatus: 'ELIGIBLE',
            reviewStatus: 'APPROVED',
          },
        ],
      },
    ];

    // Intercept auto-media routes
    await page.route('**/api/v1/admin/topics/topic-1/media-auto/plan*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(mockPlan)),
      });
    });

    await page.route('**/api/v1/admin/topics/topic-1/media-auto/runs', async (route) => {
      if (route.request().method() === 'POST') {
        currentRun = { ...currentRun, status: 'RUNNING' };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(envelope(currentRun)),
        });
      }
    });

    await page.route(`**/api/v1/admin/media-auto/runs/${currentRun.id}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(currentRun)),
      });
    });

    await page.route(`**/api/v1/admin/media-auto/runs/${currentRun.id}/process`, async (route) => {
      currentRun = {
        ...currentRun,
        status: 'SUCCEEDED',
        counts: {
          total: 4,
          processed: 4,
          succeeded: 4,
          failed: 0,
          skipped: 0,
          attached: 0,
          pending: 0,
        },
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            processed: 4,
            remainingPending: 0,
            run: currentRun,
          }),
        ),
      });
    });

    await page.route(`**/api/v1/admin/media-auto/runs/${currentRun.id}/items*`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(runItems, { page: 1, limit: 20, total: runItems.length, totalPages: 1 })),
      });
    });

    await page.route('**/api/v1/admin/media-assets/media-tts-draft-1/approve', async (route) => {
      const audioCand = runItems[1].candidates[0];
      audioCand.reviewStatus = 'APPROVED';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ id: 'media-tts-draft-1', status: 'APPROVED' })),
      });
    });

    await page.route(`**/api/v1/admin/media-auto/runs/${currentRun.id}/items/*/attach`, async (route) => {
      const url = route.request().url();
      if (url.includes('item-img-acc-1')) {
        runItems[0].status = 'ATTACHED';
      } else if (url.includes('item-aud-acc')) {
        runItems[1].status = 'ATTACHED';
      } else if (url.includes('item-img-acc-2')) {
        runItems[2].status = 'ATTACHED';
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            success: true,
            item: { id: 'attached-item', status: 'ATTACHED' },
          }),
        ),
      });
    });

    // 1. Navigate to Topic Editor
    await page.goto('/admin/content/topics/topic-1');
    await expect(page.getByRole('heading', { name: 'Biên tập chủ đề' })).toBeVisible();

    // 2. Locate and click "Tự động bổ sung Media" button
    const autoMediaBtn = page.getByRole('button', { name: 'Tự động bổ sung Media' });
    await expect(autoMediaBtn).toBeVisible();
    await autoMediaBtn.click();

    // 3. Inspect Plan View
    await expect(page.getByRole('heading', { name: 'Tự động bổ sung Media cho Chủ đề' })).toBeVisible();
    await expect(page.getByText('Độ phủ Media thực tế')).toBeVisible();
    await expect(page.getByText('Tổng số nghĩa (Senses)')).toBeVisible();
    await expect(page.getByText('Từ vựng riêng biệt')).toBeVisible();
    await expect(page.getByText('Nghĩa thiếu Ảnh', { exact: true })).toBeVisible();
    await expect(page.getByText('Từ thiếu Audio', { exact: true })).toBeVisible();
    await expect(page.getByText('1 ảnh / 1 audio')).toBeVisible();

    // Take screenshot of Plan View
    await page.screenshot({ path: `${ARTIFACTS_DIR}/auto_media_plan_view.png` });

    // 4. Start Auto Media Run
    const startRunBtn = page.getByRole('button', { name: 'Bắt đầu chuẩn bị đề xuất' });
    await expect(startRunBtn).toBeVisible();
    await startRunBtn.click();

    // 5. Inspect Run Progress View
    await expect(page.getByText('Mã tiến trình (Run ID):')).toBeVisible();
    await expect(page.getByText('run-stage7-07q-101')).toBeVisible();

    // Advance batch processing
    const processBatchBtn = page.getByRole('button', { name: 'Xử lý 5 mục' });
    if (await processBatchBtn.isVisible()) {
      await processBatchBtn.click();
    }

    await expect(page.getByText('Hoàn thành đề xuất')).toBeVisible();
    // Take screenshot of Run View
    await page.screenshot({ path: `${ARTIFACTS_DIR}/auto_media_run_progress.png` });

    // 6. Transition to Review Queue
    const reviewQueueBtn = page.getByRole('button', { name: /Mở hàng đợi kiểm duyệt & Gắn/ });
    await expect(reviewQueueBtn).toBeVisible();
    await reviewQueueBtn.click();

    // Inspect Review Queue Items
    await expect(page.getByText('Danh sách ứng viên cần Admin duyệt & gắn có chủ đích')).toBeVisible();
    await expect(page.locator('span', { hasText: 'ẢNH (SENSE)' }).first()).toBeVisible();
    await expect(page.locator('span', { hasText: 'AUDIO (ENTRY)' }).first()).toBeVisible();

    // Take screenshot of Review Queue
    await page.screenshot({ path: `${ARTIFACTS_DIR}/auto_media_review_queue.png` });

    // Candidate 1 (Image for accommodation Sense) is APPROVED -> click "Gắn vào mục"
    const attachFirstBtn = page.getByRole('button', { name: 'Gắn vào mục' }).first();
    await expect(attachFirstBtn).toBeEnabled();
    await attachFirstBtn.click();
    await expect(page.getByText('Đã gắn', { exact: true }).first()).toBeVisible();

    // Candidate 2 (Audio for accommodation Entry) is DRAFT -> click "Duyệt asset"
    const approveAssetBtn = page.getByRole('button', { name: 'Duyệt asset' });
    await expect(approveAssetBtn).toBeVisible();
    await approveAssetBtn.click();

    // After approval, candidate becomes APPROVED
    await expect(page.getByText('ĐÃ DUYỆT', { exact: true }).nth(1)).toBeVisible();

    // Candidate 3 has existing media -> click "Gắn vào mục" -> verify Overwrite Confirmation dialog
    const attachThirdBtn = page.getByRole('button', { name: 'Gắn vào mục' }).last();
    await attachThirdBtn.click();

    // Overwrite Confirmation Dialog
    await expect(page.getByText('Xác nhận ghi đè Media cũ')).toBeVisible();
    await expect(page.getByText(/Thao tác này sẽ thay thế tệp media hiện tại/)).toBeVisible();
    const confirmOverwriteBtn = page.getByRole('button', { name: 'Xác nhận ghi đè' });
    await confirmOverwriteBtn.click();

    // Close Modal
    await page.keyboard.press('Escape');

    // 7. Verify Published Topic Guard
    state.topic.status = 'PUBLISHED';
    await page.reload();
    await expect(page.getByRole('button', { name: 'Gỡ xuất bản' })).toBeVisible();

    // In published state, button is disabled in TopicVocabulary
    const autoMediaBtnPublished = page.getByRole('button', { name: 'Tự động bổ sung Media' });
    await expect(autoMediaBtnPublished).toBeDisabled();
    await autoMediaBtnPublished.scrollIntoViewIfNeeded();

    // Take screenshot of Published Guard
    await page.screenshot({ path: `${ARTIFACTS_DIR}/auto_media_published_guard.png` });
  });

  test('Safe Error Handling: Backend 404 does not invent fake media fallback', async ({ page }) => {
    await mockAdmin(page);

    // Mock 404 on plan endpoint
    await page.route('**/api/v1/admin/topics/topic-1/media-auto/plan*', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'Endpoint not implemented on backend',
          error: { code: 'NOT_FOUND', details: [] },
        }),
      });
    });

    await page.goto('/admin/content/topics/topic-1');
    const autoMediaBtn = page.getByRole('button', { name: 'Tự động bổ sung Media' });
    await expect(autoMediaBtn).toBeVisible();
    await autoMediaBtn.click();

    // Verifies clear Vietnamese error message
    await expect(page.getByText('404 — Không tìm thấy nội dung')).toBeVisible();
    // Verifies no fake/synthetic candidates are rendered
    await expect(page.getByText('Tổng số nghĩa (Senses)')).not.toBeVisible();
  });

  test('Responsive Reflow: 375px mobile viewport displays without overflow', async ({ page }) => {
    await mockAdmin(page);
    await page.setViewportSize({ width: 375, height: 812 });

    await page.route('**/api/v1/admin/topics/topic-1/media-auto/plan*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            revision: 'rev_375px_test',
            counts: {
              linkedSenses: 5,
              distinctEntries: 5,
              alreadyPlayable: 0,
              missingImage: 5,
              missingAudio: 5,
              reusableImage: 0,
              reusableAudio: 0,
              needsReview: 0,
              blocked: 0,
              ineligible: 0,
            },
            items: [],
            meta: { page: 1, limit: 20, total: 5, totalPages: 1 },
          }),
        ),
      });
    });

    await page.goto('/admin/content/topics/topic-1');
    const autoMediaBtn = page.getByRole('button', { name: 'Tự động bổ sung Media' });
    await expect(autoMediaBtn).toBeVisible();
    await autoMediaBtn.click();

    await expect(page.getByRole('heading', { name: 'Tự động bổ sung Media cho Chủ đề' })).toBeVisible();
    // Check no horizontal scroll overflow on the modal content
    const modalContent = page.locator('div[role="dialog"]');
    await expect(modalContent).toBeVisible();
    const scrollWidth = await modalContent.evaluate((el) => el.scrollWidth);
    const clientWidth = await modalContent.evaluate((el) => el.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);
  });
});

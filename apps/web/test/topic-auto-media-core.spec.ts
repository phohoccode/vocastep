import { test, expect } from '@playwright/test';
import {
  isAutoMediaCandidate,
  isAutoMediaItem,
  isAutoMediaPlanCounts,
  isAutoMediaPlanResponse,
  isAutoMediaRunSummary,
  type AutoMediaCandidate,
  type AutoMediaItem,
  type AutoMediaPlanCounts,
  type AutoMediaPlanResponse,
  type AutoMediaRunSummary,
} from '../src/lib/topic-auto-media-contracts';
import { topicAutoMediaApi } from '../src/lib/topic-auto-media-api';
import { translateAdminError } from '../src/features/admin/admin-errors';
import { ApiClientError } from '../src/lib/api-client';

test.describe('Topic Auto Media — Contracts & Runtime Type Guards', () => {
  const validCounts: AutoMediaPlanCounts = {
    linkedSenses: 6,
    distinctEntries: 5,
    alreadyPlayable: 3,
    missingImage: 2,
    missingAudio: 1,
    reusableImage: 1,
    reusableAudio: 1,
    needsReview: 0,
    blocked: 0,
    ineligible: 0,
  };

  const validCandidate: AutoMediaCandidate = {
    type: 'IMAGE',
    mediaAssetId: 'med_img_01',
    previewUrl: 'https://images.example.com/thumb.jpg',
    provider: 'LIBRARY',
    license: 'CC_BY_SA',
    attribution: 'Photo by Contributor / Wikimedia Commons',
    rightsStatus: 'ELIGIBLE',
    reviewStatus: 'APPROVED',
  };

  const validAudioCandidate: AutoMediaCandidate = {
    type: 'AUDIO',
    mediaAssetId: 'med_aud_01',
    previewUrl: 'https://audio.example.com/pronunciation.mp3',
    provider: 'GOOGLE_TTS',
    license: 'PROPRIETARY_INTERNAL',
    attribution: 'Google Cloud Text-to-Speech (VocaStep)',
    rightsStatus: 'ELIGIBLE',
    reviewStatus: 'DRAFT',
  };

  const validItem: AutoMediaItem = {
    id: 'item_01',
    runId: 'run_01',
    type: 'IMAGE',
    targetId: 'sense_01',
    entryId: 'entry_01',
    senseId: 'sense_01',
    headword: 'accommodation',
    meaningVi: 'chỗ ở, nơi lưu trú',
    revision: 'rev_hash_abc123',
    eligible: true,
    missing: true,
    status: 'SUCCEEDED',
    candidates: [validCandidate],
  };

  test('isAutoMediaPlanCounts validates numerical coverage metrics', () => {
    expect(isAutoMediaPlanCounts(validCounts)).toBe(true);
    expect(isAutoMediaPlanCounts({ ...validCounts, missingImage: '2' })).toBe(false);
    expect(isAutoMediaPlanCounts(null)).toBe(false);
  });

  test('isAutoMediaCandidate validates Image and Audio candidate structures', () => {
    expect(isAutoMediaCandidate(validCandidate)).toBe(true);
    expect(isAutoMediaCandidate(validAudioCandidate)).toBe(true);
    expect(isAutoMediaCandidate({ type: 'VIDEO', provider: 'UNKNOWN' })).toBe(false);
    expect(isAutoMediaCandidate(null)).toBe(false);
  });

  test('isAutoMediaItem validates target specificity (Sense for Image, Entry for Audio)', () => {
    expect(isAutoMediaItem(validItem)).toBe(true);

    const audioItem: AutoMediaItem = {
      ...validItem,
      id: 'item_02',
      type: 'AUDIO',
      targetId: 'entry_01',
      senseId: null,
      candidates: [validAudioCandidate],
    };
    expect(isAutoMediaItem(audioItem)).toBe(true);
    expect(isAutoMediaItem({ ...validItem, eligible: 'yes' })).toBe(false);
  });

  test('isAutoMediaPlanResponse validates root envelope and pagination metadata', () => {
    const plan: AutoMediaPlanResponse = {
      revision: '64_hex_chars_revision_hash_1234567890abcdef1234567890abcdef12345678',
      counts: validCounts,
      items: [validItem],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    };
    expect(isAutoMediaPlanResponse(plan)).toBe(true);
    expect(isAutoMediaPlanResponse({ ...plan, revision: 12345 })).toBe(false);
  });

  test('isAutoMediaRunSummary validates durable run summary and counters', () => {
    const summary: AutoMediaRunSummary = {
      id: 'run_stage7_07q_test',
      topicId: 'topic_01',
      status: 'RUNNING',
      modes: ['REUSE', 'IMAGE_SEARCH'],
      revision: 'rev_hash_123',
      counts: {
        total: 5,
        processed: 2,
        succeeded: 2,
        failed: 0,
        skipped: 0,
        attached: 0,
        pending: 3,
      },
      createdAt: '2026-10-23T05:00:00.000Z',
      updatedAt: '2026-10-23T05:00:10.000Z',
    };
    expect(isAutoMediaRunSummary(summary)).toBe(true);
    expect(isAutoMediaRunSummary({ ...summary, counts: null })).toBe(false);
  });
});

test.describe('Topic Auto Media — API Client Request Construction', () => {
  const originalFetch = globalThis.fetch;

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('getPlan clamps limit parameter to maximum 50', async () => {
    let capturedUrl = '';
    globalThis.fetch = async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: {
            revision: 'rev_123',
            counts: {
              linkedSenses: 5,
              distinctEntries: 5,
              alreadyPlayable: 5,
              missingImage: 0,
              missingAudio: 0,
              reusableImage: 0,
              reusableAudio: 0,
              needsReview: 0,
              blocked: 0,
              ineligible: 0,
            },
            items: [],
            meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await topicAutoMediaApi.getPlan('mock-token', 'topic_01', { page: 1, limit: 100 });
    expect(capturedUrl).toContain('limit=50');
    expect(res.revision).toBe('rev_123');
  });

  test('startRun sends Idempotency-Key and valid modes body', async () => {
    let capturedHeaders: HeadersInit | undefined;
    let capturedBody: string | undefined;

    globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = init?.headers;
      capturedBody = init?.body as string;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Run created',
          data: {
            id: 'run_created_01',
            topicId: 'topic_01',
            status: 'PENDING',
            modes: ['REUSE', 'IMAGE_SEARCH'],
            revision: 'rev_123',
            counts: {
              total: 3,
              processed: 0,
              succeeded: 0,
              failed: 0,
              skipped: 0,
              attached: 0,
              pending: 3,
            },
            createdAt: '2026-10-23T05:00:00.000Z',
            updatedAt: '2026-10-23T05:00:00.000Z',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await topicAutoMediaApi.startRun(
      'mock-token',
      'topic_01',
      { revision: 'rev_123', modes: ['REUSE', 'IMAGE_SEARCH'] },
      '00000000-0000-4000-8000-000000000001',
    );

    const headers = capturedHeaders as Record<string, string>;
    expect(headers['Idempotency-Key']).toBe('00000000-0000-4000-8000-000000000001');
    const parsedBody = JSON.parse(capturedBody!);
    expect(parsedBody.revision).toBe('rev_123');
    expect(parsedBody.modes).toEqual(['REUSE', 'IMAGE_SEARCH']);
    expect(res.id).toBe('run_created_01');
  });

  test('attachItem forwards expectedRevision, mediaAssetId, and optional expectedExistingMediaId', async () => {
    let capturedBody: string | undefined;

    globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = init?.body as string;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Media attached',
          data: {
            success: true,
            item: {
              id: 'item_01',
              type: 'IMAGE',
              targetId: 'sense_01',
              entryId: 'entry_01',
              headword: 'apple',
              revision: 'rev_123',
              eligible: true,
              missing: false,
              status: 'ATTACHED',
              candidates: [],
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await topicAutoMediaApi.attachItem(
      'mock-token',
      'run_01',
      'item_01',
      {
        mediaAssetId: 'med_app_01',
        expectedRevision: 'rev_123',
        expectedExistingMediaId: 'med_old_01',
      },
    );

    const parsed = JSON.parse(capturedBody!);
    expect(parsed.mediaAssetId).toBe('med_app_01');
    expect(parsed.expectedRevision).toBe('rev_123');
    expect(parsed.expectedExistingMediaId).toBe('med_old_01');
    expect(res.item.status).toBe('ATTACHED');
  });
});

test.describe('Topic Auto Media — Error Code Mappings & Safe Fallbacks', () => {
  test('AUTO_MEDIA_PUBLISHED_TARGET explains unpublish requirement', () => {
    const err = new ApiClientError(409, 'AUTO_MEDIA_PUBLISHED_TARGET', 'Topic is currently published.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('Chủ đề đang ở trạng thái xuất bản');
    expect(formatted.summary).toContain('PUBLISHED');
    expect(formatted.nextActions[0]).toContain('Gỡ xuất bản');
  });

  test('AUTO_MEDIA_STALE explains plan revision mismatch', () => {
    const err = new ApiClientError(409, 'AUTO_MEDIA_STALE', 'The topic revision is stale.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('Bản kế hoạch đã lỗi thời');
    expect(formatted.nextActions[0]).toContain('Tải lại kế hoạch');
  });

  test('AUTO_MEDIA_TOPIC_TOO_LARGE informs about 2000 senses limit', () => {
    const err = new ApiClientError(413, 'AUTO_MEDIA_TOPIC_TOO_LARGE', 'Topic exceeds 2000 senses.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('Chủ đề vượt quá quy mô cho phép');
    expect(formatted.summary).toContain('2000');
  });

  test('AUTO_MEDIA_TTS_CONSENT_REQUIRED guides user to confirm rights', () => {
    const err = new ApiClientError(400, 'AUTO_MEDIA_TTS_CONSENT_REQUIRED', 'TTS rights confirmation required.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('Chưa xác nhận điều khoản TTS');
    expect(formatted.fieldErrors['confirmRights']).toBeDefined();
  });

  test('AUTO_MEDIA_RUN_NOT_FOUND handles missing run safely', () => {
    const err = new ApiClientError(404, 'AUTO_MEDIA_RUN_NOT_FOUND', 'Run was not found.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('Không tìm thấy tiến trình bổ sung media');
    expect(formatted.summary).toContain('không tồn tại');
  });

  test('Generic 404 does not invent fake media fallback', () => {
    const err = new ApiClientError(404, 'NOT_FOUND', 'API endpoint missing.');
    const formatted = translateAdminError(err);
    expect(formatted.title).toBe('404 — Không tìm thấy nội dung');
    expect(formatted.reasons[0]).not.toContain('fake');
  });
});

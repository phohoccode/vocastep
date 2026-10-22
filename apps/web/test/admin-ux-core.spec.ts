import { expect, test } from '@playwright/test';
import {
  generateSlug,
  evaluatePublicationReadiness,
  translateAdminError,
} from '../src/features/admin/admin-errors';
import type { AdminTopic, AdminEntry } from '../src/lib/admin-types';
import { topicFixture } from './admin-fixtures';

test.describe('Admin UX Core — Slug Generation', () => {
  test('converts Vietnamese diacritics and phrases to clean lowercase ASCII slugs', () => {
    expect(generateSlug('Gia đình & Mái ấm thân yêu!')).toBe(
      'gia-dinh-mai-am-than-yeu',
    );
    expect(
      generateSlug('   --- Động Vật Hoang Dã (Wild Animals) #2026 --- '),
    ).toBe('dong-vat-hoang-da-wild-animals-2026');
    expect(generateSlug('Từ Vựng Tiếng Anh Giao Tiếp')).toBe(
      'tu-vung-tieng-anh-giao-tiep',
    );
    expect(generateSlug('Hello World')).toBe('hello-world');
    expect(generateSlug('   ')).toBe('');
  });
});

test.describe('Admin UX Core — Publication Readiness Checklist', () => {
  test('evaluates incomplete draft topic as not ready with precise unmet criteria', () => {
    const topic = topicFixture(); // empty vocabulary, DRAFT
    const readiness = evaluatePublicationReadiness(topic);

    expect(readiness.isReady).toBe(false);
    expect(readiness.passedCount).toBe(1); // title/description/slug are set
    expect(readiness.totalCount).toBe(5);

    const minSenses = readiness.items.find((i) => i.id === 'minimum-senses');
    expect(minSenses?.passed).toBe(false);
    expect(minSenses?.currentValue).toBe('0/5 nghĩa');

    const images = readiness.items.find((i) => i.id === 'approved-images');
    expect(images?.passed).toBe(false);
    expect(images?.currentValue).toBe('0/0 nghĩa');

    const audios = readiness.items.find((i) => i.id === 'approved-audios');
    expect(audios?.passed).toBe(false);
    expect(audios?.currentValue).toBe('0/0 từ');
  });

  test('passes publication readiness only when all 5 criteria are fulfilled', () => {
    const makeAssoc = (id: string, word: string, order: number) => ({
      topicId: 'topic-1',
      vocabularySenseId: `sense-${id}`,
      displayOrder: order,
      note: null,
      vocabularySense: {
        id: `sense-${id}`,
        entryId: `entry-${id}`,
        definitionEn: `def ${id}`,
        meaningVi: `nghĩa ${id}`,
        partOfSpeech: 'noun',
        exampleSentence: null,
        exampleTranslationVi: null,
        cefrLevel: 'A1' as const,
        status: 'PUBLISHED' as const,
        imageMediaId: `img-${id}`,
        imageMedia: {
          id: `img-${id}`,
          type: 'IMAGE' as const,
          status: 'APPROVED' as const,
          publicUrl: 'https://img',
          storageKey: null,
          mimeType: 'image/webp',
          altText: null,
          locale: null,
          accent: null,
          source: null,
          attribution: null,
          license: null,
          reviewedById: null,
          reviewedAt: null,
          rejectionReason: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
        entry: {
          id: `entry-${id}`,
          headword: word,
          normalizedHeadword: word,
          status: 'PUBLISHED' as const,
          ipa: null,
          pronunciationAudioId: `aud-${id}`,
          pronunciationAudio: {
            id: `aud-${id}`,
            type: 'AUDIO' as const,
            status: 'APPROVED' as const,
            publicUrl: 'https://aud',
            storageKey: null,
            mimeType: 'audio/mpeg',
            altText: null,
            locale: null,
            accent: null,
            source: null,
            attribution: null,
            license: null,
            reviewedById: null,
            reviewedAt: null,
            rejectionReason: null,
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    });

    const readyTopic: AdminTopic = {
      ...topicFixture(),
      cefrLevel: 'A1',
      vocabulary: [
        makeAssoc('1', 'cat', 1),
        makeAssoc('2', 'dog', 2),
        makeAssoc('3', 'bird', 3),
        makeAssoc('4', 'fish', 4),
        makeAssoc('5', 'lion', 5),
      ],
    };

    const readiness = evaluatePublicationReadiness(readyTopic);
    expect(readiness.isReady).toBe(true);
    expect(readiness.passedCount).toBe(5);
    expect(readiness.items.every((i) => i.passed)).toBe(true);
  });

  test('detects CEFR mismatch in linked vocabulary senses', () => {
    const topic: AdminTopic = {
      ...topicFixture(),
      cefrLevel: 'A1',
      vocabulary: [
        {
          topicId: 'topic-1',
          vocabularySenseId: 'sense-1',
          displayOrder: 1,
          note: null,
          vocabularySense: {
            id: 'sense-1',
            entryId: 'entry-1',
            definitionEn: 'def',
            meaningVi: 'nghĩa B2',
            partOfSpeech: null,
            exampleSentence: null,
            exampleTranslationVi: null,
            imageMediaId: null,
            cefrLevel: 'B2', // mismatch
            status: 'PUBLISHED',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        },
      ],
    };
    const readiness = evaluatePublicationReadiness(topic);
    const cefrItem = readiness.items.find((i) => i.id === 'cefr-alignment');
    expect(cefrItem?.passed).toBe(false);
    expect(cefrItem?.currentValue).toContain('1 nghĩa lệch CEFR');
  });
});

test.describe('Admin UX Core — Actionable Error Translation', () => {
  test('translates minimumFiveSenses and mediaRequired errors into friendly Vietnamese with actions', () => {
    const rawError = {
      status: 400,
      code: 'VALIDATION_ERROR',
      details: [
        {
          field: 'vocabulary',
          codes: ['minimumFiveSenses'],
          messages: [
            'Attach at least five distinct vocabulary senses before publishing.',
          ],
        },
        {
          field: 'vocabulary.0.image',
          codes: ['mediaRequired'],
          messages: ['Attach a usable approved image asset.'],
        },
        {
          field: 'vocabulary.0.audio',
          codes: ['mediaRequired'],
          messages: ['Attach a usable approved audio asset.'],
        },
      ],
      requestId: 'req-test-123',
    };

    const entryContext: AdminEntry = {
      id: 'entry-1',
      headword: 'apple',
      normalizedHeadword: 'apple',
      status: 'DRAFT',
      ipa: null,
      pronunciationAudioId: null,
      senses: [
        {
          id: 'sense-1',
          entryId: 'entry-1',
          definitionEn: 'a fruit',
          meaningVi: 'quả táo',
          partOfSpeech: 'noun',
          exampleSentence: null,
          exampleTranslationVi: null,
          cefrLevel: 'A1',
          status: 'DRAFT',
          imageMediaId: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };

    const translated = translateAdminError(rawError, {
      topic: { ...topicFixture(), vocabulary: [] },
      entry: entryContext,
    });

    expect(translated.title).toBe('Chủ đề chưa thể xuất bản');
    expect(translated.summary).toBe(
      'Bạn cần hoàn tất một vài mục trước khi xuất bản:',
    );
    expect(translated.reasons).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Thêm ít nhất 5 mục từ vựng'),
        expect.stringContaining('quả táo'),
      ]),
    );
    expect(translated.nextActions.length).toBeGreaterThanOrEqual(2);
    expect(translated.technicalDetails?.requestId).toBe('req-test-123');
  });

  test('translates 409 unpublishRequired with clear guidance to unpublish dependent topics', () => {
    const conflictError = {
      status: 409,
      code: 'CONFLICT',
      details: [
        {
          field: 'topic',
          codes: ['unpublishRequired'],
          messages: ['Must unpublish dependent topics before archiving.'],
        },
      ],
    };

    const translated = translateAdminError(conflictError);
    expect(translated.title).toBe('Xung đột trạng thái nội dung');
    expect(translated.reasons[0]).toContain(
      'Must unpublish dependent topics before archiving.',
    );
    expect(translated.nextActions).toEqual(
      expect.arrayContaining([expect.stringContaining('Gỡ xuất bản')]),
    );
  });

  test('translates authentication and authorization states accurately', () => {
    const authExpired = translateAdminError({ status: 401 });
    expect(authExpired.title).toBe('Phiên đăng nhập đã hết hạn');

    const forbidden = translateAdminError({ status: 403 });
    expect(forbidden.title).toBe('403 — Không có quyền thực hiện');

    const notFound = translateAdminError({ status: 404 });
    expect(notFound.title).toBe('404 — Không tìm thấy nội dung');

    const networkError = translateAdminError({ status: 0 });
    expect(networkError.title).toBe('Không thể kết nối máy chủ');
  });

  test('translates DECISION_LIMIT_EXCEEDED (reproduction of 453/500 decisions case) with actionable Vietnamese copy and non-empty reasons', () => {
    // 04N-B Root cause reproduction fixture:
    // Local pre-commit throws ApiClientError with 400, DECISION_LIMIT_EXCEEDED, and details: []
    const limitError = {
      status: 400,
      code: 'DECISION_LIMIT_EXCEEDED',
      message:
        'Số lượng quyết định (500) vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết. Vui lòng chọn tối đa 100 dòng.',
      details: [],
      requestId: undefined,
    };

    const translated = translateAdminError(limitError);
    expect(translated.title).toBe('Vượt quá giới hạn dòng cam kết');
    expect(translated.summary).toBe(
      'Mỗi lần nạp dữ liệu chỉ được xử lý tối đa 100 dòng quyết định.',
    );
    expect(translated.reasons.length).toBeGreaterThan(0);
    expect(translated.reasons[0]).toContain(
      'vượt quá giới hạn tối đa 100 dòng',
    );
    expect(translated.fieldErrors['decisions']).toBeDefined();
    expect(translated.nextActions).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Quay lại bước Xem trước'),
      ]),
    );
  });

  test('translates backend decisions arrayMaxSize error into clear Vietnamese reason and fieldError', () => {
    const backendArrayLimitError = {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: [
        {
          field: 'decisions',
          codes: ['arrayMaxSize'],
          messages: ['Exceeds the allowed number of items.'],
        },
      ],
      requestId: 'import-http-123',
    };

    const translated = translateAdminError(backendArrayLimitError);
    expect(translated.title).toBe('Vượt quá giới hạn dòng cam kết');
    expect(translated.reasons.length).toBeGreaterThan(0);
    expect(translated.reasons[0]).toContain('tối đa 100');
    expect(translated.fieldErrors['decisions']).toBeDefined();
    expect(translated.technicalDetails?.requestId).toBe('import-http-123');
  });

  test('translates backend nested confirmation errors (confirmCefr, confirmSourceRights) with row numbers', () => {
    const cefrError = {
      status: 400,
      code: 'VALIDATION_ERROR',
      details: [
        {
          field: 'decisions.0.confirmCefr',
          codes: ['equals'],
          messages: ['Must match the required value.'],
        },
        {
          field: 'decisions.2.confirmSourceRights',
          codes: ['equals'],
          messages: ['Must match the required value.'],
        },
      ],
    };

    const translated = translateAdminError(cefrError);
    expect(translated.title).toBe('Thông tin chưa hợp lệ');
    expect(translated.fieldErrors['confirmCefr']).toBeDefined();
    expect(translated.fieldErrors['confirmSourceRights']).toBeDefined();
    expect(translated.reasons).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Dòng thứ 1 trong danh sách nạp: Chưa xác nhận cấp độ CEFR'),
        expect.stringContaining('Dòng thứ 3 trong danh sách nạp: Chưa cam kết bản quyền'),
      ]),
    );
  });

  test('translates backend service conflict rows.N.decision and stale previewHash/revision 409', () => {
    const rowConflict = {
      status: 400,
      code: 'VALIDATION_ERROR',
      details: [
        {
          field: 'rows.7.decision',
          codes: ['CONFIRMATION_REQUIRED'],
          messages: ['Confirmation required before committing.'],
        },
      ],
    };

    const translatedRow = translateAdminError(rowConflict);
    expect(translatedRow.fieldErrors['row-7']).toBeDefined();
    expect(translatedRow.reasons[0]).toContain('Dòng 7: Chưa tích chọn đủ cam kết biên tập bắt buộc.');

    const staleConflict = {
      status: 409,
      code: 'CONFLICT',
      details: [
        {
          field: 'previewHash',
          codes: ['PREVIEW_STALE'],
          messages: ['Preview snapshot has changed.'],
        },
      ],
      requestId: 'req-stale-409',
    };

    const translatedStale = translateAdminError(staleConflict);
    expect(translatedStale.title).toBe('Phiên xem trước đã thay đổi hoặc hết hạn');
    expect(translatedStale.reasons[0]).toContain('Preview snapshot has changed.');
    expect(translatedStale.technicalDetails?.requestId).toBe('req-stale-409');
  });

  test('guarantees reasons is NEVER empty for arbitrary 400/422 without details and preserves requestId', () => {
    const emptyDetailsError = {
      status: 400,
      code: 'CUSTOM_REJECTION',
      message: 'Lô dữ liệu đã bị khóa bởi quản trị viên khác.',
      details: [],
      requestId: 'req-fallback-999',
    };

    const translated = translateAdminError(emptyDetailsError);
    expect(translated.reasons.length).toBeGreaterThan(0);
    expect(translated.reasons[0]).toBe('Lô dữ liệu đã bị khóa bởi quản trị viên khác.');
    expect(translated.reasons[1]).toBe('Mã yêu cầu (Request ID): req-fallback-999');
  });
});

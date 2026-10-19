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
});

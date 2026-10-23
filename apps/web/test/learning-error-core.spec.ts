import { test, expect } from '@playwright/test';
import { ApiClientError } from '../src/lib/api-client';
import {
  parseLearningError,
  learningErrorMessage,
} from '../src/features/learning/learning-error';

test.describe('Learning Error Parser & Accurate Diagnostics (Prompt 07L-B / UNIT_MOCK)', () => {
  test('1. Generic 422 UNPROCESSABLE_ENTITY with empty details produces honest message without false media claims', () => {
    const error = new ApiClientError(
      422,
      'UNPROCESSABLE_ENTITY',
      'Request could not be processed',
      [],
      'req-test-422-generic',
      [],
    );

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(422);
    expect(parsed.code).toBe('UNPROCESSABLE_ENTITY');
    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Chưa thể bắt đầu học chủ đề này');
    expect(parsed.message).toBe(
      'Hiện chưa thể bắt đầu học chủ đề này. Nội dung có thể chưa đáp ứng điều kiện luyện tập. Hãy thử chủ đề khác hoặc liên hệ hỗ trợ và cung cấp mã yêu cầu.',
    );
    expect(parsed.requestId).toBe('req-test-422-generic');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
    expect(parsed.canRetry).toBe(false);

    // Must NOT falsely claim that media or images/audio are missing
    expect(parsed.message).not.toContain('hình/âm thanh');
    expect(parsed.message).not.toContain('thiếu từ vựng');

    expect(learningErrorMessage(error)).toBe(parsed.message);
  });

  test('2. 422 with TOPIC_NOT_PUBLISHED provides accurate unpublished guidance', () => {
    const error = new ApiClientError(
      422,
      'TOPIC_NOT_PUBLISHED',
      'Topic not published',
      [],
      'req-unpublished',
      ['TOPIC_NOT_PUBLISHED'],
    );

    const parsed = parseLearningError(error);

    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Chủ đề chưa phát hành');
    expect(parsed.message).toContain('Chủ đề này chưa được phát hành để luyện tập');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
  });

  test('3. 422 with server-confirmed INSUFFICIENT_APPROVED_SENSES explains vocabulary threshold', () => {
    const error = new ApiClientError(
      422,
      'TOPIC_NOT_READY',
      'Insufficient vocabulary senses',
      [],
      'req-vocab',
      ['INSUFFICIENT_APPROVED_SENSES'],
    );

    const parsed = parseLearningError(error);

    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Chủ đề chưa đủ từ vựng');
    expect(parsed.message).toContain('Chủ đề chưa có đủ số lượng từ vựng đạt chuẩn');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
  });

  test('4. 422 with server-confirmed INSUFFICIENT_MEDIA states media requirement only when verified by server', () => {
    const error = new ApiClientError(
      422,
      'TOPIC_NOT_READY',
      'Missing approved media',
      [],
      'req-media',
      ['INSUFFICIENT_MEDIA'],
    );

    const parsed = parseLearningError(error);

    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Tư liệu học tập chưa sẵn sàng');
    expect(parsed.message).toContain('tư liệu hình ảnh hoặc âm thanh');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
  });

  test('5. 422 with TOPIC_NOT_LEARNING_READY explains editorial in-progress status', () => {
    const error = new ApiClientError(
      422,
      'TOPIC_NOT_LEARNING_READY',
      'Editorial review required',
      [],
      'req-draft-topic',
      [],
    );

    const parsed = parseLearningError(error);

    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Chủ đề chưa sẵn sàng luyện tập');
    expect(parsed.message).toContain('giai đoạn biên tập');
  });

  test('6. Auth 401 maps to session expiration and suggests login', () => {
    const error = new ApiClientError(401, 'UNAUTHORIZED', 'Invalid token', [], 'req-401');

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(401);
    expect(parsed.category).toBe('auth');
    expect(parsed.title).toBe('Phiên đăng nhập đã hết hạn');
    expect(parsed.message).toBe('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.');
    expect(parsed.suggestLogin).toBe(true);
    expect(parsed.canRetry).toBe(false);
  });

  test('7. Permission 403 maps to forbidden and explains student role requirement', () => {
    const error = new ApiClientError(403, 'FORBIDDEN', 'Learners only', [], 'req-403');

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(403);
    expect(parsed.category).toBe('forbidden');
    expect(parsed.title).toBe('Không có quyền truy cập');
    expect(parsed.message).toBe('Bạn không có quyền truy cập bài học này.');
  });

  test('8. Not Found 404 maps to missing content notice', () => {
    const error = new ApiClientError(404, 'NOT_FOUND', 'Topic missing', [], 'req-404');

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(404);
    expect(parsed.category).toBe('not_found');
    expect(parsed.title).toBe('Không tìm thấy nội dung');
    expect(parsed.message).toContain('Không tìm thấy bài học hoặc bài học không thuộc tài khoản của bạn.');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
  });

  test('9. State conflict 409 explains updated content and allows retry/abandon', () => {
    const error = new ApiClientError(409, 'CONFLICT', 'State changed', [], 'req-409');

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(409);
    expect(parsed.category).toBe('conflict');
    expect(parsed.title).toBe('Trạng thái bài học đã thay đổi');
    expect(parsed.message).toContain('Trạng thái bài học đã thay đổi');
    expect(parsed.canRetry).toBe(true);
  });

  test('10. Network error status 0 maps to connection loss notice with retry', () => {
    const error = new ApiClientError(0, 'NETWORK_ERROR', 'Network down');

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(0);
    expect(parsed.category).toBe('system');
    expect(parsed.title).toBe('Mất kết nối mạng');
    expect(parsed.message).toContain('Mất kết nối');
    expect(parsed.canRetry).toBe(true);
  });

  test('11. Server errors (500, 503) map to service unavailable without claiming topic defects', () => {
    const error500 = new ApiClientError(500, 'INTERNAL_SERVER_ERROR', 'Crash', [], 'req-500');
    const parsed500 = parseLearningError(error500);

    expect(parsed500.category).toBe('system');
    expect(parsed500.title).toBe('Dịch vụ học tập chưa khả dụng');
    expect(parsed500.message).toBe('Dịch vụ học tập chưa khả dụng. Hãy thử lại sau.');
    expect(parsed500.canRetry).toBe(true);
    expect(parsed500.suggestExploreOtherTopics).toBe(false);

    const error503 = new ApiClientError(503, 'SERVICE_UNAVAILABLE', 'Overload', [], 'req-503');
    const parsed503 = parseLearningError(error503);
    expect(parsed503.category).toBe('system');
    expect(parsed503.message).toBe('Dịch vụ học tập chưa khả dụng. Hãy thử lại sau.');
  });

  test('12. requestId extraction binds only clean alphanumeric/hyphen identifiers', () => {
    const errorValid = new ApiClientError(422, 'UNPROCESSABLE_ENTITY', 'Error', [], 'req_123-abc.456');
    expect(parseLearningError(errorValid).requestId).toBe('req_123-abc.456');

    // Potentially malicious or oversized requestId is sanitized to undefined
    const errorOversized = new ApiClientError(422, 'UNPROCESSABLE_ENTITY', 'Error', [], 'a'.repeat(150));
    expect(parseLearningError(errorOversized).requestId).toBeUndefined();

    const errorXss = new ApiClientError(422, 'UNPROCESSABLE_ENTITY', 'Error', [], '<script>alert(1)</script>');
    expect(parseLearningError(errorXss).requestId).toBeUndefined();
  });

  test('13. Codex handoff reason codes: MISSING_APPROVED_IMAGES & MISSING_APPROVED_AUDIO', () => {
    const errorImg = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-img',
      ['MISSING_APPROVED_IMAGES'],
    );
    const parsedImg = parseLearningError(errorImg);
    expect(parsedImg.title).toBe('Chưa đủ hình ảnh minh họa');
    expect(parsedImg.message).toContain('hình ảnh minh họa được duyệt');

    const errorAudio = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-audio',
      ['MISSING_APPROVED_AUDIO'],
    );
    const parsedAudio = parseLearningError(errorAudio);
    expect(parsedAudio.title).toBe('Chưa đủ âm thanh phát âm');
    expect(parsedAudio.message).toContain('bản phát âm âm thanh được duyệt');
  });

  test('14. Codex handoff reason codes: NOT_ENOUGH_PLAYABLE_VOCABULARY & CONTENT_REVIEW_PENDING', () => {
    const errorVocab = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-vocab',
      ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
    );
    const parsedVocab = parseLearningError(errorVocab);
    expect(parsedVocab.title).toBe('Chưa đủ từ vựng phân biệt để luyện tập');
    expect(parsedVocab.message).toBe(
      'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
    );

    const errorReview = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-review',
      ['CONTENT_REVIEW_PENDING'],
    );
    const parsedReview = parseLearningError(errorReview);
    expect(parsedReview.title).toBe('Nội dung đang chờ biên tập duyệt');
    expect(parsedReview.message).toContain('chuẩn bị xuất bản');
  });

  test('15. Codex handoff reason codes: CONTENT_LEVEL_MISMATCH, MEDIA_NOT_READY, CONTENT_QUALITY_REVIEW_REQUIRED', () => {
    const errorLevel = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-lvl',
      ['CONTENT_LEVEL_MISMATCH'],
    );
    expect(parseLearningError(errorLevel).title).toBe('Nội dung cần điều chỉnh trình độ');

    const errorMedia = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-media',
      ['MEDIA_NOT_READY'],
    );
    expect(parseLearningError(errorMedia).title).toBe('Tư liệu học tập chưa sẵn sàng');

    const errorQuality = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-qual',
      ['CONTENT_QUALITY_REVIEW_REQUIRED'],
    );
    expect(parseLearningError(errorQuality).title).toBe('Cần kiểm duyệt chất lượng');
  });

  test('16. details array item with codes property is parsed correctly into reasons', () => {
    // Simulating Codex backend envelope: { error: { code: 'LEARNING_TOPIC_NOT_READY', details: [{ field: 'topic', codes: ['MISSING_APPROVED_IMAGES'] }] } }
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [{ field: 'topic', codes: ['MISSING_APPROVED_IMAGES'], messages: ['Illustration missing'] }],
      'req-details-codes',
      ['MISSING_APPROVED_IMAGES'],
    );
    const parsed = parseLearningError(error);
    expect(parsed.title).toBe('Chưa đủ hình ảnh minh họa');
  });

  test('17. 07O incident: NOT_ENOUGH_PLAYABLE_VOCABULARY without counts produces grounded distinct vocabulary message', () => {
    // Grounded incident payload from Prompt 07O-B
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'This topic is not ready for practice. Please choose another topic or try again later.',
      [
        {
          field: 'topic',
          codes: ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
          messages: ['This topic does not yet have enough distinct playable words.'],
        },
      ],
      'b4054af4-99c8-4cb6-99ee-404cb0180c2d',
      ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
    );

    const parsed = parseLearningError(error);

    expect(parsed.status).toBe(422);
    expect(parsed.category).toBe('not_ready');
    expect(parsed.title).toBe('Chưa đủ từ vựng phân biệt để luyện tập');
    expect(parsed.message).toBe(
      'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
    );
    expect(parsed.requestId).toBe('b4054af4-99c8-4cb6-99ee-404cb0180c2d');
    expect(parsed.suggestExploreOtherTopics).toBe(true);
    expect(parsed.canRetry).toBe(false);

    // CRITICAL: Must NOT falsely assert missing media or missing audio/images
    expect(parsed.message).not.toContain('thiếu ảnh');
    expect(parsed.message).not.toContain('thiếu audio');
    expect(parsed.message).not.toContain('hình ảnh');
    expect(parsed.message).not.toContain('âm thanh');
  });

  test('18. NOT_ENOUGH_PLAYABLE_VOCABULARY with authoritative counts renders precise breakdown', () => {
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'This topic is not ready for practice.',
      [
        {
          field: 'topic',
          codes: ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
          messages: ['Insufficient distinct playable items'],
          displayCount: 5,
          eligibleCount: 1,
          minRequired: 5,
        },
      ],
      'req-with-counts',
      ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
    );

    const parsed = parseLearningError(error);

    expect(parsed.title).toBe('Chưa đủ từ vựng phân biệt để luyện tập');
    expect(parsed.message).toBe(
      'Chủ đề có 5 mục hiển thị nhưng hiện chỉ có 1 từ vựng khác nhau đủ điều kiện luyện tập; cần tối thiểu 5 từ.',
    );
  });

  test('19. Synonym INSUFFICIENT_DISTINCT_WORDS maps to distinct playable vocabulary notice', () => {
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [],
      'req-distinct-synonym',
      ['INSUFFICIENT_DISTINCT_WORDS'],
    );

    const parsed = parseLearningError(error);
    expect(parsed.title).toBe('Chưa đủ từ vựng phân biệt để luyện tập');
    expect(parsed.message).toBe(
      'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
    );
  });

  test('20. ACTIVITY_MEDIA_NOT_READY with shared image message details informs student truthfully', () => {
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'Topic not ready',
      [
        {
          field: 'topic',
          codes: ['ACTIVITY_MEDIA_NOT_READY'],
          messages: ['Some words share the same practice image.'],
        },
      ],
      'req-shared-img',
      ['ACTIVITY_MEDIA_NOT_READY'],
    );

    const parsed = parseLearningError(error);
    expect(parsed.title).toBe('Tư liệu hoạt động chưa sẵn sàng');
    expect(parsed.message).toBe(
      'Một số từ vựng đang dùng chung hình ảnh minh họa; cần chuẩn bị tư liệu riêng biệt cho hoạt động này.',
    );
  });

  test('21. Codex 07O refined contract: NOT_ENOUGH_PLAYABLE_VOCABULARY + ACTIVITY_MEDIA_NOT_READY combines distinct requirement with shared media reason', () => {
    const error = new ApiClientError(
      422,
      'LEARNING_TOPIC_NOT_READY',
      'This topic is not ready for practice. Please choose another topic or try again later.',
      [
        {
          field: 'topic',
          codes: ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
          messages: ['This topic does not yet have enough distinct playable words.'],
        },
        {
          field: 'topic',
          codes: ['ACTIVITY_MEDIA_NOT_READY'],
          messages: ['Some words share the same practice images and pronunciation audio.'],
        },
      ],
      'req-codex-refined-07o',
      ['NOT_ENOUGH_PLAYABLE_VOCABULARY', 'ACTIVITY_MEDIA_NOT_READY'],
    );

    const parsed = parseLearningError(error);
    expect(parsed.status).toBe(422);
    expect(parsed.title).toBe('Chưa đủ từ vựng phân biệt để luyện tập');
    expect(parsed.message).toContain(
      'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
    );
    expect(parsed.message).toContain(
      'Một số từ vựng đang dùng chung hình ảnh minh họa và âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt.',
    );
  });
});


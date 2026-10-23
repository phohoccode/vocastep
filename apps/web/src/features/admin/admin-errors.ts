import { ApiClientError } from '@/lib/api-client';
import type {
  AdminTopic,
  AdminEntry,
  AdminAssociation,
  AdminSense,
  AdminMedia,
} from '@/lib/admin-types';
import type { FieldValidationError } from '@/lib/types';

export interface FormattedAdminError {
  title: string;
  summary: string;
  reasons: string[];
  nextActions: string[];
  fieldErrors: Record<string, string>;
  technicalDetails?: {
    code?: string;
    status?: number;
    requestId?: string;
    details?: { field: string; codes: string[]; messages: string[] }[];
  };
}

/**
 * Converts a title to a clean, lowercase, hyphen-separated slug suitable for VocaStep topics.
 * Handles Vietnamese diacritics, strips special punctuation, and collapses multiple hyphens.
 */
export function generateSlug(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritical marks
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '') // Keep letters, digits, spaces, and hyphens
    .trim()
    .replace(/[\s_]+/g, '-') // Convert spaces and underscores to hyphens
    .replace(/-+/g, '-') // Collapse multiple hyphens
    .replace(/^-|-$/g, ''); // Trim leading/trailing hyphens
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  passed: boolean;
  currentValue: string;
  targetValue: string;
  hint: string;
}

export interface TopicReadinessReport {
  isReady: boolean;
  passedCount: number;
  totalCount: number;
  items: ReadinessCheckItem[];
}

/**
 * Authoritatively calculates the publication readiness checklist on the client
 * based on current loaded topic data. Server remains the ultimate gatekeeper.
 */
export function evaluatePublicationReadiness(
  topic: AdminTopic | null | undefined,
): TopicReadinessReport {
  if (!topic) {
    return { isReady: false, passedCount: 0, totalCount: 5, items: [] };
  }

  const vocabulary = topic.vocabulary ?? [];
  const vocabularyCount = vocabulary.length;

  // Helper to extract sense and media across canonical and summary shapes
  const getSense = (item: AdminAssociation) =>
    item.vocabularySense ?? (item as unknown as { sense?: AdminSense }).sense;
  const getImage = (sense?: AdminSense) =>
    sense
      ? (sense.imageMedia ?? (sense as unknown as { image?: AdminMedia }).image)
      : undefined;
  const getEntry = (sense?: AdminSense) => sense?.entry;
  const getAudio = (entry?: AdminEntry) =>
    entry
      ? (entry.pronunciationAudio ??
        (entry as unknown as { audioMedia?: AdminMedia }).audioMedia)
      : undefined;

  // 1. Basic information check
  const hasTitle = !!topic.title?.trim();
  const hasSlug =
    !!topic.slug?.trim() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug);
  const hasDesc = !!topic.description?.trim();
  const hasCefr = !!topic.cefrLevel;
  const basicInfoPassed = hasTitle && hasSlug && hasDesc && hasCefr;

  // 2. Minimum five vocabulary senses
  const minimumSensesPassed = vocabularyCount >= 5;

  // 3. CEFR Level alignment: all associated senses must match topic's CEFR level
  const mismatchedCefrSenses = vocabulary.filter((item) => {
    const s = getSense(item);
    return s && s.cefrLevel !== topic.cefrLevel;
  });
  const cefrAlignmentPassed =
    vocabularyCount > 0 && mismatchedCefrSenses.length === 0;

  // 4. Approved Image assets: every sense must have an APPROVED image
  const sensesWithApprovedImage = vocabulary.filter((item) => {
    const s = getSense(item);
    return getImage(s)?.status === 'APPROVED';
  });
  const allImagesApproved =
    vocabularyCount > 0 && sensesWithApprovedImage.length === vocabularyCount;

  // 5. Approved Audio assets: every entry must have an APPROVED pronunciation audio
  const entriesWithApprovedAudio = vocabulary.filter((item) => {
    const s = getSense(item);
    const e = getEntry(s);
    return getAudio(e)?.status === 'APPROVED';
  });
  const allAudiosApproved =
    vocabularyCount > 0 && entriesWithApprovedAudio.length === vocabularyCount;

  const items: ReadinessCheckItem[] = [
    {
      id: 'basic-info',
      label: 'Thông tin chủ đề cơ bản',
      passed: basicInfoPassed,
      currentValue: basicInfoPassed ? 'Đầy đủ' : 'Chưa hoàn tất',
      targetValue: 'Tên, slug hợp lệ, mô tả và cấp độ CEFR',
      hint: basicInfoPassed
        ? 'Thông tin cơ bản đã đạt yêu cầu.'
        : 'Cần điền đầy đủ tên, slug chữ thường không dấu, mô tả và cấp độ CEFR.',
    },
    {
      id: 'minimum-senses',
      label: 'Số lượng nghĩa từ vựng',
      passed: minimumSensesPassed,
      currentValue: `${vocabularyCount}/5 nghĩa`,
      targetValue: 'Tối thiểu 5 nghĩa',
      hint: minimumSensesPassed
        ? `Đã liên kết đủ ${vocabularyCount} nghĩa từ vựng.`
        : `Hiện có ${vocabularyCount}/5 nghĩa. Cần liên kết thêm ít nhất ${5 - vocabularyCount} nghĩa nữa.`,
    },
    {
      id: 'cefr-alignment',
      label: 'Đồng nhất cấp độ CEFR',
      passed: cefrAlignmentPassed,
      currentValue:
        vocabularyCount === 0
          ? 'Chưa có từ'
          : cefrAlignmentPassed
            ? `Tất cả thuộc ${topic.cefrLevel}`
            : `${mismatchedCefrSenses.length} nghĩa lệch CEFR`,
      targetValue: `Tất cả nghĩa phải cùng cấp độ ${topic.cefrLevel}`,
      hint: cefrAlignmentPassed
        ? `Tất cả nghĩa liên kết đều thuộc cấp độ ${topic.cefrLevel}.`
        : mismatchedCefrSenses.length > 0
          ? `Có ${mismatchedCefrSenses.length} nghĩa không khớp cấp độ ${topic.cefrLevel} của chủ đề. Hãy gỡ liên kết hoặc đổi nghĩa.`
          : 'Cần liên kết từ vựng để kiểm tra cấp độ.',
    },
    {
      id: 'approved-images',
      label: 'Hình ảnh minh họa đã duyệt',
      passed: allImagesApproved,
      currentValue: `${sensesWithApprovedImage.length}/${vocabularyCount} nghĩa`,
      targetValue: '100% nghĩa có ảnh APPROVED',
      hint: allImagesApproved
        ? 'Tất cả nghĩa đã có hình ảnh đã được duyệt.'
        : `Còn ${vocabularyCount - sensesWithApprovedImage.length} nghĩa chưa có hình ảnh hoặc hình ảnh chưa được duyệt (APPROVED).`,
    },
    {
      id: 'approved-audios',
      label: 'Âm thanh phát âm đã duyệt',
      passed: allAudiosApproved,
      currentValue: `${entriesWithApprovedAudio.length}/${vocabularyCount} từ`,
      targetValue: '100% từ có audio APPROVED',
      hint: allAudiosApproved
        ? 'Tất cả từ vựng đã có âm thanh phát âm đã được duyệt.'
        : `Còn ${vocabularyCount - entriesWithApprovedAudio.length} từ chưa có âm thanh phát âm hoặc âm thanh chưa được duyệt (APPROVED).`,
    },
  ];

  const passedCount = items.filter((i) => i.passed).length;
  const isReady = passedCount === items.length;

  return {
    isReady,
    passedCount,
    totalCount: items.length,
    items,
  };
}

/**
 * Translates machine error codes, validation paths, and HTTP statuses
 * into clear, actionable natural Vietnamese copy following the 5-level UX hierarchy.
 */
export function translateAdminError(
  error: unknown,
  context?: { topic?: AdminTopic | null; entry?: AdminEntry | null },
): FormattedAdminError {
  if (!error) {
    return {
      title: 'Không thể hoàn tất yêu cầu',
      summary: 'Đã xảy ra lỗi không xác định.',
      reasons: [],
      nextActions: ['Vui lòng tải lại trang và thử lại.'],
      fieldErrors: {},
    };
  }

  const errObj =
    typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)
      : undefined;

  const isApiError = error instanceof ApiClientError;
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : isApiError
        ? error.status
        : 0;
  const code =
    typeof errObj?.code === 'string'
      ? errObj.code
      : isApiError
        ? error.code
        : '';
  const details: FieldValidationError[] = Array.isArray(errObj?.details)
    ? (errObj.details as FieldValidationError[])
    : isApiError
      ? error.details
      : [];
  const requestId =
    typeof errObj?.requestId === 'string'
      ? errObj.requestId
      : isApiError
        ? error.requestId
        : undefined;

  const rawMessage =
    typeof errObj?.message === 'string'
      ? errObj.message
      : isApiError
        ? error.message
        : '';

  const fieldErrors: Record<string, string> = {};
  const reasons: string[] = [];
  const nextActions: string[] = [];
  let title = 'Không thể hoàn tất yêu cầu';
  let summary = 'Kiểm tra các trường và trạng thái nội dung.';

  // 1. Map specific HTTP statuses
  if (status === 401) {
    title = 'Phiên đăng nhập đã hết hạn';
    summary = 'Phiên làm việc quản trị của bạn không còn hiệu lực.';
    reasons.push('Thời gian đăng nhập đã hết hoặc tài khoản đã đăng xuất.');
    nextActions.push('Đăng nhập lại để tiếp tục chỉnh sửa nội dung.');
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 403) {
    title = '403 — Không có quyền thực hiện';
    summary =
      'Tài khoản của bạn không có quyền thực hiện thao tác quản trị này.';
    reasons.push(
      'Hệ thống yêu cầu quyền Quản trị viên (ADMIN) và được xác thực tại máy chủ.',
    );
    nextActions.push(
      'Kiểm tra lại tài khoản hoặc liên hệ quản trị viên cấp cao.',
    );
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 404) {
    if (code === 'AUTO_MEDIA_RUN_NOT_FOUND' || code === 'AUTO_MEDIA_ITEM_NOT_FOUND') {
      title = 'Không tìm thấy tiến trình bổ sung media';
      summary = 'Tiến trình tự động bổ sung hoặc mục cần xử lý không tồn tại trên máy chủ.';
      reasons.push(rawMessage || 'Tiến trình có thể đã kết thúc hoặc bị hủy.');
      nextActions.push('Quay lại chủ đề và khởi tạo lượt bổ sung mới nếu cần.');
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }

    title = '404 — Không tìm thấy nội dung';
    summary = 'Nội dung yêu cầu không tồn tại hoặc đã bị thay đổi.';
    reasons.push(
      'Chủ đề, từ vựng hoặc tệp media có thể đã bị xóa hoặc thay đổi mã định danh.',
    );
    nextActions.push('Tải lại danh sách để đối chiếu trạng thái mới nhất.');
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 503) {
    title = 'Dịch vụ chưa sẵn sàng';
    summary =
      'API hoặc xác thực chưa khả dụng. Không có thay đổi nào được xác nhận.';
    reasons.push(
      'Hệ thống máy chủ hoặc dịch vụ lưu trữ media đang trong quá trình khởi động hoặc bảo trì.',
    );
    nextActions.push('Vui lòng đợi vài phút rồi nhấn "Tải lại".');
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 0) {
    title = 'Không thể kết nối máy chủ';
    summary =
      'Không thể kết nối. Kết quả thao tác chưa được xác nhận; tải lại trước khi thử lại.';
    reasons.push(
      'Kết nối mạng bị gián đoạn hoặc máy chủ API chưa phản hồi yêu cầu.',
    );
    nextActions.push(
      'Kiểm tra kết nối mạng và tải lại trang trước khi thử lại.',
    );
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 415) {
    title = 'Định dạng tệp không được hỗ trợ';
    summary = 'Máy chủ từ chối định dạng tệp hoặc codec âm thanh đã tải lên.';
    if (code === 'UPLOAD_AUDIO_ONLY_REQUIRED') {
      reasons.push(
        'Tệp tải lên phải là audio độc lập (chỉ chứa 1 track âm thanh, không chứa video).',
      );
    } else if (code === 'UPLOAD_UNSUPPORTED_AUDIO_CODEC') {
      reasons.push(
        'Định dạng codec không được hỗ trợ. Vui lòng dùng M4A AAC-LC (mono/stereo) hoặc chuyển sang MP3 / WAV.',
      );
    } else {
      reasons.push(
        rawMessage ||
          'Vui lòng sử dụng tệp ảnh JPEG, PNG, WebP hoặc âm thanh MP3, WAV, OGG, M4A (AAC-LC).',
      );
    }
    nextActions.push(
      'Kiểm tra và chuyển đổi tệp sang MP3, WAV hoặc AAC-LC chuẩn rồi thử lại.',
    );
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  if (status === 413) {
    title = 'Dung lượng yêu cầu vượt quá giới hạn';
    summary = 'Nội dung hoặc chủ đề vượt quá kích thước xử lý tối đa cho phép.';
    if (code === 'AUTO_MEDIA_TOPIC_TOO_LARGE') {
      title = 'Chủ đề vượt quá quy mô cho phép';
      summary =
        'Chủ đề có hơn 2000 nghĩa, vượt quá giới hạn an toàn của chức năng tự động bổ sung media.';
      reasons.push(
        rawMessage || 'Số lượng nghĩa tối đa được hỗ trợ tự động là 2000.',
      );
      nextActions.push(
        'Tách chủ đề thành các chủ đề nhỏ hơn hoặc bổ sung media theo nhóm thủ công.',
      );
    } else {
      reasons.push(rawMessage || 'Dữ liệu tải lên hoặc payload yêu cầu quá lớn.');
      nextActions.push('Giảm kích thước dữ liệu gửi lên máy chủ rồi thử lại.');
    }
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  // 2. Map 409 Conflict Errors (Unpublish Required, Stale State, Unique violations, Auto Media)
  if (status === 409) {
    if (code === 'AUTO_MEDIA_PUBLISHED_TARGET') {
      title = 'Chủ đề đang ở trạng thái xuất bản';
      summary =
        'Không thể tự động bổ sung hoặc sửa đổi media khi chủ đề đang PUBLISHED.';
      reasons.push(
        rawMessage ||
          'Cần gỡ xuất bản chủ đề về trạng thái DRAFT trước khi bổ sung media.',
      );
      nextActions.push(
        'Nhấn "Gỡ xuất bản" trong bảng thông tin chủ đề trước khi thực hiện.',
      );
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_STALE') {
      title = 'Bản kế hoạch đã lỗi thời';
      summary =
        'Dữ liệu chủ đề hoặc các liên kết từ vựng đã thay đổi trên máy chủ.';
      reasons.push(
        rawMessage ||
          'Mã phiên bản (revision) hiện tại không còn khớp với máy chủ.',
      );
      nextActions.push(
        'Tải lại kế hoạch tự động bổ sung để cập nhật phiên bản mới nhất.',
      );
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_BUSY') {
      title = 'Tiến trình đang bận';
      summary = 'Một tác vụ xử lý khác đang thực thi trên tiến trình này.';
      reasons.push(
        rawMessage || 'Khoá xử lý (lease) của tiến trình đang hoạt động.',
      );
      nextActions.push('Vui lòng đợi vài giây rồi thử lại.');
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_DUPLICATE_RUN') {
      title = 'Tiến trình đã tồn tại';
      summary =
        'Một tiến trình bổ sung media đang được thực thi cho chủ đề này.';
      reasons.push(
        rawMessage || 'Vui lòng kiểm tra tiến trình đang chạy hoặc đợi hoàn tất.',
      );
      nextActions.push('Mở tiến trình đang hoạt động để tiếp tục xử lý.');
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_OVERWRITE_CONSENT_REQUIRED') {
      title = 'Yêu cầu xác nhận ghi đè';
      summary = 'Mục từ vựng này đã có tệp media liên kết từ trước.';
      reasons.push(
        rawMessage ||
          'Cần xác nhận thay thế tệp media hiện tại bằng ứng viên mới.',
      );
      nextActions.push('Tích chọn xác nhận ghi đè media cũ trước khi gắn.');
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_CANDIDATE_INVALID') {
      title = 'Ứng viên media không hợp lệ';
      summary =
        'Tệp media ứng viên chưa được duyệt hoặc không đủ điều kiện liên kết.';
      reasons.push(
        rawMessage ||
          'Chỉ có thể gắn tệp media đã được duyệt (APPROVED) và đúng loại (ảnh cho nghĩa, audio cho từ).',
      );
      nextActions.push('Duyệt media trước hoặc chọn ứng viên media hợp lệ khác.');
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_RETRY_LIMIT') {
      title = 'Vượt quá số lần thử lại';
      summary =
        'Mục này đã đạt giới hạn thử lại tối đa cho phép trên máy chủ.';
      reasons.push(
        rawMessage || 'Không thể thử lại tự động thêm lần nào nữa.',
      );
      nextActions.push(
        'Kiểm tra nguyên nhân lỗi hoặc tìm kiếm / tải lên media thủ công.',
      );
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }
    if (code === 'AUTO_MEDIA_BUDGET_EXCEEDED') {
      title = 'Vượt quá hạn mức ký tự TTS';
      summary =
        'Số lượng ký tự phát âm cần tạo vượt quá hạn mức tối đa cho phép.';
      reasons.push(
        rawMessage ||
          'Vui lòng giảm số từ cần tạo hoặc điều chỉnh hạn mức ký tự dự toán.',
      );
      nextActions.push(
        'Bỏ chọn bớt các mục từ hoặc liên hệ quản trị viên để nâng hạn mức.',
      );
      return {
        title,
        summary,
        reasons,
        nextActions,
        fieldErrors,
        technicalDetails: { status, code, requestId },
      };
    }

    title = 'Xung đột trạng thái nội dung';
    summary =
      'Xung đột nội dung. Có thể cần gỡ xuất bản các chủ đề liên quan hoặc tải lại trạng thái mới nhất.';

    const unpublishDetail = details.find((d) =>
      d.codes.includes('unpublishRequired'),
    );
    const staleDetail = details.find(
      (d) =>
        d.codes.includes('PREVIEW_STALE') ||
        d.codes.includes('REVISION_CONFLICT') ||
        d.field === 'previewHash' ||
        d.field === 'expectedRevision',
    );

    if (unpublishDetail) {
      summary =
        'Không thể sửa đổi hoặc lưu trữ vì nội dung đang được sử dụng trong các chủ đề đã xuất bản.';
      reasons.push(
        unpublishDetail.messages.join(' ') ||
          'Chủ đề phụ thuộc đang ở trạng thái PUBLISHED.',
      );
      nextActions.push(
        'Vào danh sách chủ đề, tìm các chủ đề liên quan và nhấn "Gỡ xuất bản" trước.',
      );
      nextActions.push(
        'Sau khi gỡ xuất bản các chủ đề phụ thuộc, bạn có thể chỉnh sửa nội dung này.',
      );
    } else if (
      staleDetail ||
      rawMessage.includes('previewHash') ||
      rawMessage.includes('revision') ||
      rawMessage.includes('hết hạn')
    ) {
      title = 'Phiên xem trước đã thay đổi hoặc hết hạn';
      summary =
        'Dữ liệu hoặc trạng thái lô nhập trên máy chủ đã thay đổi. Phiên xem trước hiện tại không còn hiệu lực.';
      const msg =
        staleDetail?.messages.join(' ') ||
        rawMessage ||
        'Mã xem trước (previewHash) hoặc số hiệu phiên bản (revision) không còn khớp với máy chủ.';
      reasons.push(msg);
      if (staleDetail?.field) {
        fieldErrors[staleDetail.field] = msg;
      }
      nextActions.push(
        'Tải lại bước Xem trước để cập nhật bản xem trước mới nhất rồi thử lại.',
      );
    } else {
      reasons.push(
        rawMessage ||
          'Nội dung đang được liên kết hoặc đã có thay đổi khác trên máy chủ.',
      );
      if (requestId) {
        reasons.push(`Mã yêu cầu (Request ID): ${requestId}`);
      }
      nextActions.push(
        'Tải lại trang để lấy trạng thái mới nhất rồi thực hiện lại thao tác.',
      );
    }

    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  // 3. Map Validation Errors (400 / 422)
  if (status === 400 || status === 422) {
    title = 'Thông tin chưa hợp lệ';
    summary = 'Vui lòng kiểm tra lại các mục cần điền bên dưới:';

    // Check if this is a bulk import specific error code
    const isLimitExceeded =
      code === 'DECISION_LIMIT_EXCEEDED' ||
      details.some(
        (d) => d.field === 'decisions' && d.codes.includes('arrayMaxSize'),
      );
    const isEmptySelection =
      code === 'EMPTY_SELECTION' ||
      details.some(
        (d) => d.field === 'decisions' && d.codes.includes('arrayMinSize'),
      );
    const isConfirmationRequired = code === 'CONFIRMATION_REQUIRED';

    // Check if this is a publication quality gate failure
    const isPublishFailure = details.some(
      (d) =>
        d.codes.includes('minimumFiveSenses') ||
        d.codes.includes('mediaRequired') ||
        d.field.startsWith('vocabulary'),
    );

    const isGenericBackendMessage =
      !rawMessage ||
      rawMessage === 'Request validation failed' ||
      rawMessage === 'Bad Request' ||
      rawMessage === 'Validation failed';

    if (isLimitExceeded) {
      title = 'Vượt quá giới hạn dòng cam kết';
      summary = 'Mỗi lần nạp dữ liệu chỉ được xử lý tối đa 100 dòng quyết định.';
      const msg =
        !isGenericBackendMessage && code === 'DECISION_LIMIT_EXCEEDED'
          ? rawMessage
          : 'Số lượng quyết định vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết (tối đa 100 mục).';
      reasons.push(msg);
      fieldErrors['decisions'] = msg;
      nextActions.push(
        'Quay lại bước Xem trước, lọc hoặc chuyển bớt các dòng sang "Bỏ qua" (SKIP) để số lượng dòng chọn tối đa là 100.',
      );
      nextActions.push(
        'Các dòng còn lại có thể chia thành nhiều đợt nạp tiếp theo.',
      );
    } else if (isEmptySelection) {
      title = 'Chưa chọn dòng nào để nạp';
      summary = 'Bạn chưa chọn bất kỳ dòng nào để thực thi cam kết.';
      const msg =
        !isGenericBackendMessage && code === 'EMPTY_SELECTION'
          ? rawMessage
          : 'Cần có ít nhất 1 dòng được quyết định nạp (CREATE hoặc REUSE).';
      reasons.push(msg);
      fieldErrors['decisions'] = msg;
      nextActions.push(
        'Quay lại bước Xem trước và chọn ít nhất 1 dòng từ vựng để nạp.',
      );
    } else if (isConfirmationRequired) {
      title = 'Chưa hoàn tất cam kết biên tập';
      summary =
        'Vui lòng xác nhận đầy đủ các điều khoản cam kết trước khi thực hiện nạp dữ liệu.';
      const msg =
        !isGenericBackendMessage
          ? rawMessage
          : 'Bạn cần cam kết bản quyền tự biên soạn và xác nhận cấp độ CEFR cho nội dung.';
      reasons.push(msg);
      fieldErrors['confirmSourceRights'] =
        'Cần cam kết bản quyền tự biên soạn.';
      fieldErrors['confirmCefr'] = 'Cần xác nhận từ vựng đúng cấp độ CEFR.';
      nextActions.push(
        'Tích chọn cả hai ô cam kết biên tập bên dưới dialog xác nhận.',
      );
    } else if (code === 'AUTO_MEDIA_TTS_CONSENT_REQUIRED') {
      title = 'Chưa xác nhận điều khoản TTS';
      summary =
        'Yêu cầu cam kết bản quyền và xác nhận định mức ký tự trước khi tạo giọng nói phát âm.';
      const msg =
        rawMessage ||
        'Bạn cần xác nhận cam kết bản quyền và đồng ý định mức ký tự TTS.';
      reasons.push(msg);
      fieldErrors['confirmRights'] =
        'Cần cam kết bản quyền sử dụng giọng đọc TTS.';
      nextActions.push(
        'Tích chọn ô xác nhận cam kết bản quyền TTS trước khi bắt đầu tạo phát âm.',
      );
    } else if (isPublishFailure) {
      title = 'Chủ đề chưa thể xuất bản';
      summary = 'Bạn cần hoàn tất một vài mục trước khi xuất bản:';
    }

    for (const item of details) {
      const field = item.field;
      const codes = item.codes;
      const messages = item.messages;

      // Bulk Import: decisions array bounds
      if (field === 'decisions') {
        if (codes.includes('arrayMaxSize')) {
          if (!fieldErrors['decisions']) {
            title = 'Vượt quá giới hạn dòng cam kết';
            summary =
              'Mỗi lần nạp dữ liệu chỉ được xử lý tối đa 100 dòng quyết định.';
            const msg =
              messages.join(' ') ||
              'Số lượng quyết định vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết (tối đa 100 mục).';
            reasons.push(msg);
            fieldErrors['decisions'] = msg;
            if (
              !nextActions.includes(
                'Quay lại bước Xem trước và giảm số dòng nạp xuống tối đa 100 dòng.',
              )
            ) {
              nextActions.push(
                'Quay lại bước Xem trước và giảm số dòng nạp xuống tối đa 100 dòng.',
              );
            }
          }
        } else if (codes.includes('arrayMinSize')) {
          if (!fieldErrors['decisions']) {
            title = 'Chưa chọn dòng nào để nạp';
            summary = 'Cần chọn ít nhất 1 dòng quyết định nạp.';
            const msg =
              messages.join(' ') ||
              'Danh sách quyết định nạp không được để trống (cần ít nhất 1 dòng).';
            reasons.push(msg);
            fieldErrors['decisions'] = msg;
          }
        } else {
          const msg =
            messages.join(' ') ||
            codes.join(', ') ||
            'Danh sách quyết định nạp không hợp lệ.';
          reasons.push(msg);
          fieldErrors['decisions'] = msg;
        }
        continue;
      }

      // Bulk Import: nested decisions field (e.g. decisions.0.confirmCefr, decisions.0.confirmSourceRights)
      const decMatch = field.match(/^decisions\.(\d+)\.(.*)$/);
      if (decMatch) {
        const index = parseInt(decMatch[1], 10);
        const subField = decMatch[2];
        const rowLabel = `Dòng thứ ${index + 1} trong danh sách nạp`;

        if (subField === 'confirmCefr') {
          const msg = `${rowLabel}: Chưa xác nhận cấp độ CEFR (${messages.join(' ') || 'Bắt buộc xác nhận'}).`;
          reasons.push(msg);
          fieldErrors['confirmCefr'] = msg;
          fieldErrors[field] = msg;
          if (
            !nextActions.includes(
              'Xác nhận từ vựng đúng cấp độ CEFR trước khi nạp.',
            )
          ) {
            nextActions.push(
              'Xác nhận từ vựng đúng cấp độ CEFR trước khi nạp.',
            );
          }
        } else if (subField === 'confirmSourceRights') {
          const msg = `${rowLabel}: Chưa cam kết bản quyền tự biên soạn (${messages.join(' ') || 'Bắt buộc cam kết'}).`;
          reasons.push(msg);
          fieldErrors['confirmSourceRights'] = msg;
          fieldErrors[field] = msg;
          if (
            !nextActions.includes(
              'Cam kết bản quyền tự biên soạn trước khi nạp.',
            )
          ) {
            nextActions.push(
              'Cam kết bản quyền tự biên soạn trước khi nạp.',
            );
          }
        } else if (subField === 'confirmedFields') {
          const msg = `${rowLabel}: Danh sách trường xác nhận chưa đầy đủ (${messages.join(' ') || codes.join(', ')}).`;
          reasons.push(msg);
          fieldErrors[field] = msg;
        } else if (subField === 'action') {
          const msg = `${rowLabel}: Hành động không hợp lệ (chỉ chấp nhận CREATE, REUSE hoặc SKIP).`;
          reasons.push(msg);
          fieldErrors[field] = msg;
        } else if (subField === 'rowId') {
          const msg = `${rowLabel}: Mã định danh dòng (rowId) không hợp lệ.`;
          reasons.push(msg);
          fieldErrors[field] = msg;
        } else {
          const msg = `${rowLabel} (${subField}): ${messages.join(' ') || codes.join(', ')}`;
          reasons.push(msg);
          fieldErrors[field] = msg;
        }
        continue;
      }

      // Bulk Import: row-level decisions from service conflict (e.g. rows.1.decision)
      const rowMatch = field.match(/^rows\.(\d+)\.decision$/);
      if (rowMatch) {
        const rowNum = rowMatch[1];
        let msg = `Dòng ${rowNum}: Quyết định nạp chưa hợp lệ.`;
        if (codes.includes('CONFIRMATION_REQUIRED')) {
          msg = `Dòng ${rowNum}: Chưa tích chọn đủ cam kết biên tập bắt buộc.`;
        } else if (messages.length) {
          msg = `Dòng ${rowNum}: ${messages.join(' ')}`;
        }
        reasons.push(msg);
        fieldErrors[`row-${rowNum}`] = msg;
        fieldErrors[field] = msg;
        continue;
      }

      // Bulk Import: preview hash & expected revision stale / conflict
      if (
        field === 'previewHash' ||
        field === 'expectedRevision' ||
        codes.includes('PREVIEW_STALE') ||
        codes.includes('REVISION_CONFLICT')
      ) {
        title = 'Phiên xem trước đã thay đổi hoặc hết hạn';
        summary =
          'Dữ liệu hoặc trạng thái lô nhập trên máy chủ đã thay đổi. Phiên xem trước hiện tại không còn hiệu lực.';
        const msg =
          messages.join(' ') ||
          'Mã xem trước (previewHash) hoặc số hiệu phiên bản (revision) không còn khớp.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        if (
          !nextActions.includes(
            'Tải lại hoặc kiểm tra lại bước Xem trước để cập nhật mã phiên mới nhất.',
          )
        ) {
          nextActions.push(
            'Tải lại hoặc kiểm tra lại bước Xem trước để cập nhật mã phiên mới nhất.',
          );
        }
        continue;
      }

      // Bulk Import: target topic validation
      if (field === 'targetTopicId' || field.startsWith('target')) {
        const msg =
          messages.join(' ') ||
          'Thông tin chủ đề đích chưa hợp lệ hoặc chủ đề không ở trạng thái DRAFT.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }

      // Rule: minimumFiveSenses
      if (codes.includes('minimumFiveSenses') || field === 'vocabulary') {
        const vocabCount = context?.topic?.vocabulary?.length ?? 0;
        const msg = `Thêm ít nhất 5 mục từ vựng có nghĩa riêng biệt. Hiện tại: ${vocabCount}/5.`;
        reasons.push(msg);
        fieldErrors['vocabulary'] = msg;
        if (!nextActions.includes('Liên kết thêm từ vựng vào chủ đề.')) {
          nextActions.push(
            'Mở danh mục nghĩa bên dưới và liên kết thêm từ vựng cho đủ 5 mục.',
          );
        }
        continue;
      }

      // Rule: mediaRequired on vocabulary senses (image/audio)
      const vocabMatch = field.match(
        /^vocabulary(?:\.(\d+))?(?:\.(image|audio))?$/,
      );
      if (vocabMatch) {
        const indexStr = vocabMatch[1];
        const mediaKind = vocabMatch[2];
        const index =
          indexStr !== undefined ? parseInt(indexStr, 10) : undefined;

        // Try to resolve the headword / sense from context
        let itemLabel =
          index !== undefined ? `Mục từ vựng thứ ${index + 1}` : 'Từ vựng';
        if (index !== undefined && context?.topic?.vocabulary?.[index]) {
          const assoc = context.topic.vocabulary[index];
          const sense =
            assoc.vocabularySense ??
            (assoc as unknown as { sense?: AdminSense }).sense;
          const headword =
            sense?.entry?.headword ??
            (sense?.entry as unknown as { word?: string })?.word;
          const meaning = sense?.meaningVi;
          if (headword && meaning) {
            itemLabel = `Từ vựng "${headword}" (${meaning})`;
          } else if (headword) {
            itemLabel = `Từ vựng "${headword}"`;
          } else if (meaning) {
            itemLabel = `Nghĩa "${meaning}"`;
          }
        } else if (context?.entry) {
          const headword =
            context.entry.headword ??
            (context.entry as unknown as { word?: string }).word;
          const meaning = context.entry.senses?.[0]?.meaningVi;
          if (headword && meaning) {
            itemLabel = `Từ vựng "${headword}" (${meaning})`;
          } else if (headword) {
            itemLabel = `Từ vựng "${headword}"`;
          } else if (meaning) {
            itemLabel = `Nghĩa "${meaning}"`;
          }
        }

        if (mediaKind === 'audio') {
          const msg = `${itemLabel} chưa có âm thanh phát âm đã được duyệt (APPROVED).`;
          reasons.push(msg);
          fieldErrors[field] = msg;
          if (
            !nextActions.includes(
              'Gắn tệp âm thanh phát âm đã được duyệt vào từ vựng tương ứng.',
            )
          ) {
            nextActions.push(
              'Gắn tệp âm thanh phát âm đã được duyệt vào từ vựng tương ứng.',
            );
          }
        } else if (mediaKind === 'image' || codes.includes('mediaRequired')) {
          const msg = `${itemLabel} chưa có hình ảnh minh họa đã được duyệt (APPROVED).`;
          reasons.push(msg);
          fieldErrors[field] = msg;
          if (
            !nextActions.includes(
              'Gắn tệp hình ảnh đã được duyệt vào từng nghĩa từ vựng.',
            )
          ) {
            nextActions.push(
              'Gắn tệp hình ảnh đã được duyệt vào từng nghĩa từ vựng.',
            );
          }
        } else {
          const msg = `${itemLabel}: ${messages.join(' ') || codes.join(', ')}`;
          reasons.push(msg);
          fieldErrors[field] = msg;
        }
        continue;
      }

      // Rule: Slug validation
      if (field === 'slug') {
        let msg = 'Định dạng slug không hợp lệ.';
        if (codes.includes('matches')) {
          msg =
            'Slug chỉ được chứa chữ thường (a-z), chữ số (0-9) và dấu gạch nối đơn (-).';
        } else if (codes.includes('unique')) {
          msg =
            'Slug này đã được sử dụng bởi một chủ đề khác. Vui lòng chọn slug khác.';
        } else if (messages.length) {
          msg = messages.join(' ');
        }
        reasons.push(`Slug: ${msg}`);
        fieldErrors['slug'] = msg;
        nextActions.push(
          'Sửa lại slug bằng chữ thường không dấu, ví dụ: "family-and-home".',
        );
        continue;
      }

      // Rule: Title validation
      if (field === 'title') {
        const msg = messages.join(' ') || 'Vui lòng nhập tên chủ đề hợp lệ.';
        reasons.push(`Tên chủ đề: ${msg}`);
        fieldErrors['title'] = msg;
        continue;
      }

      // Rule: Description validation
      if (field === 'description') {
        const msg = messages.join(' ') || 'Vui lòng nhập mô tả cho chủ đề.';
        reasons.push(`Mô tả: ${msg}`);
        fieldErrors['description'] = msg;
        continue;
      }

      // Rule: CEFR Level
      if (field === 'cefrLevel') {
        const msg =
          messages.join(' ') ||
          'Vui lòng chọn cấp độ CEFR mục tiêu hợp lệ (PRE_A1 đến C2).';
        reasons.push(`Cấp độ CEFR: ${msg}`);
        fieldErrors['cefrLevel'] = msg;
        continue;
      }

      // Rule: Storage / Upload validation
      if (codes.includes('UPLOAD_UNSUPPORTED_TYPE')) {
        const msg =
          'Định dạng tệp không được hỗ trợ. Vui lòng dùng JPEG, PNG, WebP hoặc MP3, WAV, OGG, M4A.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_SIZE_EXCEEDED')) {
        const msg = 'Dung lượng tệp vượt quá giới hạn tối đa cho phép.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_EXPIRED')) {
        const msg = 'Phiên tải lên đã hết hạn. Vui lòng chọn lại tệp.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_INVALID_AUDIO_CONTENT')) {
        const msg = 'Tệp M4A không hợp lệ hoặc chưa đầy đủ dữ liệu audio.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_AUDIO_ONLY_REQUIRED')) {
        const msg =
          'Tệp tải lên phải là audio độc lập (chỉ chứa 1 track âm thanh, không chứa video).';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_UNSUPPORTED_AUDIO_CODEC')) {
        const msg =
          'Định dạng codec không được hỗ trợ. Vui lòng dùng M4A AAC-LC (mono/stereo) hoặc chuyển sang MP3 / WAV.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }
      if (codes.includes('UPLOAD_METADATA_MISMATCH')) {
        const msg =
          'Nội dung thực tế của tệp không khớp với định dạng hoặc chữ ký đã khai báo.';
        reasons.push(msg);
        fieldErrors[field] = msg;
        continue;
      }

      // Generic field error mapping
      const genericMsg =
        messages.join(' ') || codes.join(', ') || 'Giá trị chưa hợp lệ.';
      reasons.push(`${field}: ${genericMsg}`);
      fieldErrors[field] = genericMsg;
    }

    // Crucial fallback: ensure reasons is NEVER empty when status 400 or 422 occurs
    if (reasons.length === 0) {
      if (rawMessage) {
        reasons.push(rawMessage);
      } else if (code) {
        reasons.push(`Mã lỗi máy chủ: ${code}`);
      } else {
        reasons.push(
          'Yêu cầu không được máy chủ chấp nhận. Vui lòng kiểm tra lại thông tin.',
        );
      }
      if (requestId) {
        reasons.push(`Mã yêu cầu (Request ID): ${requestId}`);
      }
    }

    if (isPublishFailure && nextActions.length === 0) {
      nextActions.push('Bổ sung các mục từ vựng và tệp media còn thiếu.');
      nextActions.push('Duyệt media cần thiết rồi thử xuất bản lại.');
    }
  }

  // 4. Server errors (500, etc.)
  if (status >= 500 && status !== 503) {
    title = '500 — Lỗi máy chủ nội bộ';
    summary = 'Máy chủ gặp sự cố trong quá trình xử lý yêu cầu.';
    reasons.push(rawMessage || 'Đã xảy ra sự cố nội bộ phía máy chủ.');
    if (requestId) {
      reasons.push(`Mã yêu cầu (Request ID): ${requestId}`);
    }
    nextActions.push(
      'Vui lòng thử lại sau vài phút hoặc liên hệ quản trị viên hệ thống.',
    );
    return {
      title,
      summary,
      reasons,
      nextActions,
      fieldErrors,
      technicalDetails: { status, code, requestId },
    };
  }

  // Fallback next action if none generated
  if (nextActions.length === 0) {
    nextActions.push('Kiểm tra các trường có thông báo lỗi màu đỏ.');
    nextActions.push('Sửa lại thông tin theo hướng dẫn rồi thử lại.');
  }

  return {
    title,
    summary,
    reasons,
    nextActions,
    fieldErrors,
    technicalDetails: {
      status,
      code: code || (isApiError ? 'VALIDATION_ERROR' : undefined),
      requestId,
      details: details.map((d) => ({
        field: d.field,
        codes: d.codes,
        messages: d.messages,
      })),
    },
  };
}

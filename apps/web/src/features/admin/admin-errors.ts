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

  // 2. Map 409 Conflict Errors (Unpublish Required, Stale State, Unique violations)
  if (status === 409) {
    title = 'Xung đột trạng thái nội dung';
    summary =
      'Xung đột nội dung. Có thể cần gỡ xuất bản các chủ đề liên quan trước khi sửa. Hãy tải lại để đối chiếu.';

    const unpublishDetail = details.find((d) =>
      d.codes.includes('unpublishRequired'),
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
    } else {
      reasons.push(
        'Nội dung đang được liên kết hoặc đã có thay đổi khác trên máy chủ.',
      );
      nextActions.push(
        'Tải lại trang để lấy trạng thái mới nhất rồi thực hiện lại thao tác.',
      );
    }
  }

  // 3. Map Validation Errors (400 / 422)
  if (status === 400 || status === 422) {
    title = 'Thông tin chưa hợp lệ';
    summary = 'Vui lòng kiểm tra lại các mục cần điền bên dưới:';

    // Check if this is a publication quality gate failure
    const isPublishFailure = details.some(
      (d) =>
        d.codes.includes('minimumFiveSenses') ||
        d.codes.includes('mediaRequired') ||
        d.field.startsWith('vocabulary'),
    );

    if (isPublishFailure) {
      title = 'Chủ đề chưa thể xuất bản';
      summary = 'Bạn cần hoàn tất một vài mục trước khi xuất bản:';
    }

    for (const item of details) {
      const field = item.field;
      const codes = item.codes;
      const messages = item.messages;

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
          'Định dạng tệp không được hỗ trợ. Vui lòng dùng JPEG, PNG, WebP hoặc MP3, WAV, OGG.';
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

      // Generic field error mapping
      const genericMsg =
        messages.join(' ') || codes.join(', ') || 'Giá trị chưa hợp lệ.';
      reasons.push(`${field}: ${genericMsg}`);
      fieldErrors[field] = genericMsg;
    }

    if (isPublishFailure && nextActions.length === 0) {
      nextActions.push('Bổ sung các mục từ vựng và tệp media còn thiếu.');
      nextActions.push('Duyệt media cần thiết rồi thử xuất bản lại.');
    }
  }

  // Fallback next action if none generated
  if (nextActions.length === 0) {
    nextActions.push('Kiểm tra các trường có thông báo lỗi màu đỏ bên dưới.');
    nextActions.push('Sửa lại thông tin và nhấn "Lưu bản nháp" để thử lại.');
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

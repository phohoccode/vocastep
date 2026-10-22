import { request, ApiClientError } from './api-client';
import {
  isBackendSuggestionView,
  isBackendDecisionResult,
  normalizeBackendCandidate,
  normalizeCapabilities,
  type EnrichmentCapabilities,
  type EnrichmentLookupParams,
  type EnrichmentLookupResult,
  type EnrichmentApplyInput,
  type EnrichmentApplyResult,
  type EnrichmentRejectInput,
  type EnrichmentRejectResult,
  type BackendEnrichmentField,
  type FieldEditItem,
} from './admin-enrichment-contracts';

const generateUuid = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const adminEnrichmentApi = {
  /**
   * Check enrichment capabilities and approved providers from server.
   */
  capabilities: async (token: string): Promise<EnrichmentCapabilities> => {
    const response = await request<unknown>(
      '/admin/enrichments/capabilities',
      (v): v is unknown => typeof v === 'object' && v !== null,
      {},
      token,
    );
    return normalizeCapabilities(response.data);
  },

  /**
   * Look up candidate dictionary definitions, IPA, and CEFR suggestions.
   * Calls real backend POST /admin/enrichments/lookup.
   * Strictly real data: never falls back to synthetic or mock data on failure.
   */
  lookup: async (
    token: string,
    params: EnrichmentLookupParams,
  ): Promise<EnrichmentLookupResult> => {
    const targetTopicId = params.topicId?.trim() || null;

    if (!params.entryId) {
      throw new ApiClientError(
        400,
        'MISSING_TARGET_ENTRY',
        'Tra cứu từ điển yêu cầu mục từ (Entry) đích trong Content Studio.',
      );
    }

    const payload = {
      key: generateUuid(),
      target: {
        topicId: targetTopicId,
        entryId: params.entryId,
        ...(params.senseId ? { senseId: params.senseId } : {}),
      },
      provider: params.provider || 'FREE_DICTIONARY',
    };

    const { data: suggestion } = await request(
      '/admin/enrichments/lookup',
      isBackendSuggestionView,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    );

    const normalizedCandidates = suggestion.candidates.map((c) =>
      normalizeBackendCandidate(c, params.headword),
    );

    return {
      query: params.headword,
      suggestionId: suggestion.id ?? undefined,
      revision: suggestion.revision ?? undefined,
      targetHash: suggestion.targetHash,
      targetTopicId: suggestion.target.topicId ?? undefined,
      targetEntryId: suggestion.target.entryId,
      targetSenseId: suggestion.target.senseId ?? undefined,
      candidates: normalizedCandidates,
      totalMatches: normalizedCandidates.length,
      retrievedAt: new Date().toISOString(),
      provider: params.provider || suggestion.provider,
      isLive: suggestion.mode !== 'SYNTHETIC_TEST_ONLY',
      isTransient: suggestion.id === null || suggestion.transient === true,
      lookupOnly: suggestion.lookupOnly ?? false,
      requiresTopicForApply: suggestion.requiresTopicForApply ?? false,
      sourcePolicyNotice:
        suggestion.mode === 'SYNTHETIC_TEST_ONLY'
          ? 'Dữ liệu synthetic offline phục vụ kiểm thử và review nội bộ.'
          : `Dữ liệu từ nhà cung cấp ${params.provider || suggestion.provider}.`,
    };
  },

  /**
   * Apply selected candidate fields to draft entry and/or sense.
   * Dispatches to real backend POST /admin/enrichments/:id/decide with expectedRevision and targetHash.
   */
  apply: async (
    token: string,
    input: EnrichmentApplyInput,
  ): Promise<EnrichmentApplyResult> => {
    const selectedKeys = Object.entries(input.selectedFields)
      .filter(([, selected]) => Boolean(selected))
      .map(([key]) => key as BackendEnrichmentField);

    if (!input.suggestionId || !input.revision || !input.targetHash) {
      throw new ApiClientError(
        400,
        'INVALID_OPERATION',
        'Không có bản ghi đề xuất từ điển từ máy chủ để áp dụng.',
      );
    }

    const edits: FieldEditItem[] = [];

    for (const field of selectedKeys) {
      const val =
        input.appliedValues[field as keyof typeof input.appliedValues];
      if (val !== undefined && val !== null && String(val).trim()) {
        edits.push({
          field,
          value: String(val).trim(),
          evidence:
            input.manualEvidence ||
            'Admin verified enrichment through Content Studio review workspace.',
        });
      }
    }

    const decisionPayload = {
      key: input.idempotencyKey || generateUuid(),
      expectedRevision: input.revision,
      expectedTargetHash: input.targetHash,
      action: (edits.length > 0 ? 'EDIT' : 'ACCEPT') as 'ACCEPT' | 'EDIT',
      candidateId: input.candidateId,
      senseId: input.senseId,
      fields: selectedKeys,
      overwriteFields: (input.overwriteFields ??
        []) as BackendEnrichmentField[],
      edits: edits.length > 0 ? edits : undefined,
      confirmSourceRights: true as const,
      confirmCefr: selectedKeys.includes('cefrLevel')
        ? (true as const)
        : undefined,
    };

    const { data: result } = await request(
      `/admin/enrichments/${encodeURIComponent(input.suggestionId)}/decide`,
      isBackendDecisionResult,
      {
        method: 'POST',
        body: JSON.stringify(decisionPayload),
      },
      token,
    );

    return {
      success: result.status === 'ACCEPTED',
      entryId: result.entryId,
      senseId: result.senseId ?? input.senseId ?? '',
      appliedFields: result.appliedFields,
      updatedAt: new Date().toISOString(),
      status: 'DRAFT',
      publicationUnchanged: true,
    };
  },

  /**
   * Reject a candidate proposal via POST /admin/enrichments/:id/decide (action: REJECT).
   * Leaves domain content completely untouched.
   */
  reject: async (
    token: string,
    input: EnrichmentRejectInput,
  ): Promise<EnrichmentRejectResult> => {
    if (!input.suggestionId || !input.revision || !input.targetHash) {
      throw new ApiClientError(
        400,
        'INVALID_OPERATION',
        'Không có bản ghi đề xuất từ điển từ máy chủ để từ chối.',
      );
    }

    const decisionPayload = {
      key: generateUuid(),
      expectedRevision: input.revision,
      expectedTargetHash: input.targetHash,
      action: 'REJECT' as const,
      fields: [] as BackendEnrichmentField[],
      overwriteFields: [] as BackendEnrichmentField[],
    };

    await request(
      `/admin/enrichments/${encodeURIComponent(input.suggestionId)}/decide`,
      isBackendDecisionResult,
      {
        method: 'POST',
        body: JSON.stringify(decisionPayload),
      },
      token,
    );

    return {
      success: true,
      entryId: input.entryId,
      candidateId: input.candidateId,
      recordedAt: new Date().toISOString(),
    };
  },
};

export interface ProviderErrorGuidance {
  title: string;
  message: string;
  actionHint?: string;
  isRetryable: boolean;
}

/**
 * Human-friendly Vietnamese error interpreter for dictionary providers.
 * Strictly non-sensitive: explains required ENV names and license policies without secrets.
 */
export function getProviderErrorGuidance(
  code: string | undefined,
  providerId: string,
  rawMessage?: string,
): ProviderErrorGuidance {
  switch (code) {
    case 'MISSING_CREDENTIALS':
      return {
        title: 'Chưa cấu hình API Credentials',
        message:
          providerId === 'OXFORD'
            ? 'Máy chủ chưa được thiết lập biến môi trường OXFORD_APP_ID và OXFORD_APP_KEY.'
            : providerId === 'CAMBRIDGE'
              ? 'Máy chủ chưa được thiết lập biến môi trường CAMBRIDGE_API_KEY.'
              : 'Nhà cung cấp này yêu cầu API credentials tại máy chủ backend.',
        actionHint:
          'Vui lòng cấu hình biến môi trường tương ứng trong backend (.env) và khởi động lại dịch vụ.',
        isRetryable: false,
      };

    case 'LICENSE_NOT_APPROVED':
      return {
        title: 'Giấy phép chưa được phê duyệt',
        message:
          'Nguồn từ điển này chưa có thỏa thuận cấp phép sử dụng bản quyền hoặc chỉ được phép tra cứu tham khảo.',
        actionHint:
          'Dữ liệu từ nguồn này bị chặn lưu vào bản nháp VocaStep theo chính sách STAGE4_SOURCE_LICENSE_DECISIONS.',
        isRetryable: false,
      };

    case 'RATE_LIMITED':
      return {
        title: 'Vượt quá giới hạn tần suất (Rate Limit 429)',
        message: `Yêu cầu tới nhà cung cấp ${providerId} đã vượt quá hạn ngạch cho phép trong khung thời gian.`,
        actionHint: 'Vui lòng chờ giây lát trước khi thực hiện tra cứu lại.',
        isRetryable: true,
      };

    case 'UPSTREAM_UNAVAILABLE':
      return {
        title: 'Nhà cung cấp từ điển không phản hồi',
        message: `Không thể kết nối tới máy chủ của ${providerId} (lỗi mạng hoặc dịch vụ đang bảo trì).`,
        actionHint: 'Kiểm tra kết nối mạng của máy chủ backend hoặc thử lại sau.',
        isRetryable: true,
      };

    case 'FEATURE_DISABLED':
    case 'ENRICHMENT_DISABLED':
      return {
        title: 'Tính năng làm giàu từ điển đang tắt',
        message:
          'Tính năng tra cứu từ điển hiện đang ở trạng thái vô hiệu hóa (disabled) trên máy chủ.',
        actionHint:
          'Bật cờ ENRICHMENT_ENABLED=true trên môi trường backend test/local.',
        isRetryable: false,
      };

    case 'LIVE_LOOKUP_DISABLED':
      return {
        title: 'Tra cứu trực tiếp qua mạng đang tắt',
        message:
          'Máy chủ hiện chỉ cho phép chế độ Synthetic Offline. Cuộc gọi mạng ra ngoài bị chặn.',
        actionHint:
          'Cần bật cờ cho phép live lookup trên máy chủ để gọi API bên ngoài.',
        isRetryable: false,
      };

    case 'NO_MATCH':
      return {
        title: 'Không tìm thấy dữ liệu phù hợp',
        message: `Nhà cung cấp ${providerId} không có mục từ phù hợp cho từ khóa tìm kiếm.`,
        actionHint:
          'Thử kiểm tra lại chính tả hoặc tìm kiếm theo từ gốc (lemma).',
        isRetryable: false,
      };

    case 'MISSING_TOPIC_CONTEXT':
      return {
        title: 'Chưa chọn Chủ đề mục tiêu',
        message:
          'Tra cứu từ điển và đề xuất CEFR yêu cầu ngữ cảnh Chủ đề thực tế để đối chiếu cấp độ CEFR và quản lý bản quyền.',
        actionHint:
          'Vui lòng chọn một Chủ đề trong danh sách thả xuống trước khi bấm Tra cứu.',
        isRetryable: false,
      };

    case 'NOT_FOUND':
    case '404':
      return {
        title: 'Mục tiêu tra cứu không tìm thấy (404 Not Found)',
        message:
          rawMessage === 'Resource not found'
            ? 'Mục tiêu tra cứu (Chủ đề, Từ vựng hoặc Nghĩa) không tồn tại trên hệ thống, hoặc nghĩa này chưa được liên kết với chủ đề đã chọn trong cơ sở dữ liệu.'
            : rawMessage ||
              'Đường dẫn API tra cứu hoặc tài nguyên mục tiêu không tồn tại (HTTP 404).',
        actionHint:
          'Vui lòng kiểm tra lại liên kết trong mục "Nghĩa trong chủ đề" của Content Studio, hoặc chọn đúng Chủ đề mà nghĩa này trực thuộc.',
        isRetryable: false,
      };

    case 'ROUTE_NOT_FOUND':
      return {
        title: 'Không tìm thấy API endpoint',
        message:
          'Endpoint tra cứu từ điển không tồn tại trên máy chủ backend hoặc cấu hình proxy Next.js chưa hợp lệ.',
        actionHint:
          'Đảm bảo máy chủ NestJS đang chạy ở cổng 3001 và Next.js đã cấu hình rewrites cho /api/v1.',
        isRetryable: false,
      };

    default:
      return {
        title: 'Lỗi tra cứu từ điển',
        message:
          rawMessage ||
          `Đã xảy ra lỗi không xác định khi tra cứu với nhà cung cấp ${providerId}.`,
        actionHint: 'Thử lại sau hoặc chuyển sang nguồn từ điển khác.',
        isRetryable: true,
      };
  }
}

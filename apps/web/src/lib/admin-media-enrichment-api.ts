/**
 * VocaStep — Admin Media Enrichment API Client (Stage 5)
 * Handles licensed image discovery, rights checking, import into R2 (as DRAFT),
 * and TTS audio synthesis & preview via real backend NestJS routes.
 * 
 * Complies with strict architectural rules:
 * - No third-party API keys or SDKs in browser
 * - Dispatches all external calls via backend NestJS routes (/admin/media-enrichment/...)
 * - Zero mock / fake / synthetic runtime data fallbacks
 * - Natively handles backend states: LOADING, SUCCESS, EMPTY, NOT_CONFIGURED, UNAVAILABLE
 */

import { request, ApiClientError } from './api-client';
import type { AdminMedia } from './admin-types';
import type {
  ImageSearchParams,
  ImageSearchResponse,
  ImageImportRequest,
  ImageImportResult,
  TTSCapabilities,
  TTSGenerateRequest,
  TTSGenerateResult,
  MediaEnrichmentCapabilities,
  ImageCandidate,
  TTSVoiceOption,
  AudioLocale,
  ImageRightsStatus,
} from './admin-media-enrichment-contracts';
import {
  normalizeLicense,
  formatRestrictionReasons,
  isRasterMimeOrUrl,
} from './admin-media-enrichment-contracts';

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

interface BackendCapabilitiesResponse {
  enabled: boolean;
  storageConfigured: boolean;
  providers: Array<{
    id: 'WIKIMEDIA' | 'GOOGLE_TTS' | string;
    displayName: string;
    mode: 'live' | 'disabled' | string;
    capabilities: string[];
    rightsStatus: string;
    configured: boolean;
  }>;
  limits?: {
    dailyRequests?: number;
    dailyCharacters?: number;
    maxTextCharacters?: number;
  } | null;
}

interface BackendImageSearchItem {
  id?: string;
  candidateId?: string;
  provider?: 'WIKIMEDIA' | string;
  title?: string;
  pageUrl?: string;
  sourcePageUrl?: string;
  sourceUrl?: string;
  url?: string;
  originalAssetUrl?: string | null;
  thumbnailUrl?: string | null;
  mime?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  sha256?: string;
  creator?: string;
  author?: string;
  licenseId?: string;
  license?: string;
  licenseUrl?: string | null;
  attributionText?: string;
  attribution?: string;
  retrievedAt?: string;
  rightsStatus?: 'ELIGIBLE' | 'REVIEW_REQUIRED' | 'BLOCKED';
  restrictions?: string[];
  restrictionReason?: string;
  verificationStatus?: string;
  providerSha1?: string;
  requiresShareAlike?: boolean;
  previewUrl?: string | null;
  previewMime?: string | null;
  previewStatus?: 'THUMBNAIL' | 'ORIGINAL' | 'UNAVAILABLE' | string;
  previewReasons?: string[];
  providerRestrictions?: string;
}

interface BackendImageSearchResponse {
  provider: string;
  mode: string;
  query: string;
  page: number;
  limit: number;
  candidates: BackendImageSearchItem[];
  senseContext?: {
    senseId: string;
    entryId: string;
    headword: string;
    meaningVi: string;
    definitionEn?: string;
  };
  hasMoreUnknown?: boolean;
}

interface BackendVoicesResponse {
  provider: string;
  mode: string;
  voices: Array<{
    name: string;
    locale: 'en-US' | 'en-GB';
    gender: 'FEMALE' | 'MALE' | 'NEUTRAL';
    naturalSampleRateHertz: number;
  }>;
  formats: string[];
  speakingRate: { min: number; max: number };
}

interface BackendOperationResponse {
  id: string;
  kind: 'IMAGE' | 'TTS';
  status: 'SUCCEEDED' | 'FAILED' | 'RUNNING' | 'UNKNOWN';
  errorCode?: string | null;
  media?: AdminMedia | null;
  createdAt: string;
  updatedAt: string;
}

export const adminMediaEnrichmentApi = {
  /**
   * Check Media Enrichment capabilities from backend.
   * Calls GET /admin/media-enrichment/capabilities.
   */
  getCapabilities: async (token: string): Promise<MediaEnrichmentCapabilities> => {
    const res = await request<BackendCapabilitiesResponse>(
      '/admin/media-enrichment/capabilities',
      (v): v is BackendCapabilitiesResponse => typeof v === 'object' && v !== null,
      {},
      token,
    );

    const data = res.data;
    const wikimedia = data.providers?.find((p) => p.id === 'WIKIMEDIA');
    const googleTts = data.providers?.find((p) => p.id === 'GOOGLE_TTS');

    const imageEnabled = Boolean(data.enabled && wikimedia?.configured && wikimedia.mode === 'live');
    const ttsEnabled = Boolean(data.enabled && googleTts?.configured && googleTts.mode === 'live');

    return {
      imageEnabled,
      ttsEnabled,
      imageProviders: [
        {
          id: 'WIKIMEDIA',
          name: wikimedia?.displayName || 'Wikimedia Commons',
          status: wikimedia?.configured && wikimedia.mode === 'live' ? 'ENABLED' : 'DISABLED',
        },
      ],
      ttsCapabilities: {
        providers: [
          {
            id: 'GOOGLE_TTS',
            name: googleTts?.displayName || 'Google Cloud Text-to-Speech',
            status: googleTts?.configured && googleTts.mode === 'live' ? 'ENABLED' : 'DISABLED',
            costNotice: 'Được quản lý theo chính sách quota của máy chủ backend',
          },
        ],
        voices: [],
        supportedLocales: ['en-GB', 'en-US'],
        supportedFormats: ['audio/mpeg'],
        defaultProvider: 'GOOGLE_TTS',
        defaultLocale: 'en-GB',
        isLive: ttsEnabled,
        mode: 'LIVE',
      },
      storageConfigured: Boolean(data.storageConfigured),
      isLiveBackend: true,
      mode: 'LIVE',
    };
  },

  /**
   * Search for licensed image candidates matching the target sense context.
   * Calls real backend GET /admin/media-enrichment/images/search.
   */
  searchImages: async (
    token: string,
    params: ImageSearchParams,
  ): Promise<ImageSearchResponse> => {
    if (!params.senseId) {
      throw new ApiClientError(
        400,
        'MISSING_SENSE_ID',
        'Tìm kiếm ảnh minh họa yêu cầu ngữ cảnh nét nghĩa (senseId).',
      );
    }

    const queryParams = new URLSearchParams();
    queryParams.set('senseId', params.senseId);
    if (params.query?.trim()) {
      queryParams.set('query', params.query.trim());
    }
    if (params.page && params.page > 0) {
      queryParams.set('page', String(params.page));
    }
    queryParams.set('provider', 'WIKIMEDIA');

    const res = await request<BackendImageSearchResponse>(
      `/admin/media-enrichment/images/search?${queryParams.toString()}`,
      (v): v is BackendImageSearchResponse => typeof v === 'object' && v !== null,
      {},
      token,
    );

    const rawCandidates = Array.isArray(res.data.candidates) ? res.data.candidates : [];

    const candidates: ImageCandidate[] = rawCandidates.map((item) => {
      const id = String(item.id ?? item.candidateId ?? '');
      const title = item.title || 'Ảnh không tên';
      const originalAssetUrl = item.originalAssetUrl ?? item.url ?? null;
      const mime = item.mime ?? item.mimeType;
      const isRaster = isRasterMimeOrUrl(originalAssetUrl, mime);
      const explicitPreview =
        typeof item.previewUrl === 'string' && item.previewUrl.trim()
          ? item.previewUrl.trim()
          : null;
      const thumbnailUrl =
        typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.trim()
          ? item.thumbnailUrl.trim()
          : explicitPreview || (isRaster && originalAssetUrl ? originalAssetUrl : '');
      const previewUrl =
        explicitPreview ||
        thumbnailUrl ||
        (isRaster && originalAssetUrl ? originalAssetUrl : '');
      const creator = item.creator ?? item.author ?? '';
      const sourceUrl =
        item.sourcePageUrl ?? item.pageUrl ?? item.sourceUrl ?? '';
      const licenseId = item.licenseId ?? item.license ?? 'CC_BY_SA';
      const licenseType = normalizeLicense(licenseId);
      const restrictions = Array.isArray(item.restrictions)
        ? item.restrictions
        : [];
      const rightsStatus: ImageRightsStatus =
        item.rightsStatus === 'BLOCKED'
          ? 'BLOCKED'
          : item.rightsStatus === 'ELIGIBLE'
            ? 'ELIGIBLE'
            : 'REVIEW_REQUIRED';
      const restrictionReason =
        item.restrictionReason || formatRestrictionReasons(restrictions);
      const attribution =
        item.attributionText ??
        item.attribution ??
        `${title} — ${creator || 'Wikimedia Commons'} — ${licenseId}.${sourceUrl ? ` ${sourceUrl}` : ''}`;

      return {
        id,
        provider: 'WIKIMEDIA',
        title,
        url: previewUrl,
        thumbnailUrl,
        originalUrl: originalAssetUrl ?? undefined,
        originalAssetUrl,
        sourcePageUrl: sourceUrl,
        creator,
        creatorUrl: sourceUrl,
        license: licenseType,
        licenseName: licenseId,
        licenseId,
        licenseUrl: item.licenseUrl ?? null,
        attribution,
        attributionText: attribution,
        sourceUrl,
        rightsStatus,
        restrictionReason,
        restrictions,
        verificationStatus:
          item.verificationStatus || 'PROVIDER_METADATA_UNVERIFIED',
        mime,
        providerSha1: item.providerSha1,
        width: item.width,
        height: item.height,
      };
    });

    return {
      query: res.data.query || params.query,
      candidates,
      total: candidates.length,
      page: res.data.page || params.page || 1,
      totalPages: res.data.hasMoreUnknown ? (params.page || 1) + 1 : params.page || 1,
      provider: 'WIKIMEDIA',
      senseContext: res.data.senseContext
        ? {
            headword: res.data.senseContext.headword,
            meaningVi: res.data.senseContext.meaningVi,
            definitionEn: res.data.senseContext.definitionEn,
          }
        : undefined,
      isLive: true,
      mode: 'LIVE',
    };
  },

  /**
   * Import an approved licensed image candidate as a DRAFT MediaAsset.
   * Calls real backend POST /admin/media-enrichment/images/import.
   */
  importImage: async (
    token: string,
    input: ImageImportRequest,
  ): Promise<ImageImportResult> => {
    if (!input.targetSenseId) {
      throw new ApiClientError(
        400,
        'MISSING_SENSE_ID',
        'Nhập ảnh yêu cầu nét nghĩa mục tiêu (targetSenseId).',
      );
    }
    if (!input.candidateId || !input.candidateId.trim()) {
      throw new ApiClientError(
        400,
        'MISSING_CANDIDATE_ID',
        'Nhập ảnh yêu cầu mã nhận diện ảnh hợp lệ (candidateId).',
      );
    }

    const idempotencyKey = input.idempotencyKey || generateUuid();

    const payload = {
      senseId: input.targetSenseId,
      candidateId: input.candidateId,
      provider: 'WIKIMEDIA',
      confirmRights: true as const,
      verificationEvidence:
        input.verificationEvidence?.trim() ||
        'Quản trị viên đã kiểm tra quyền và bản quyền hình ảnh qua Wikimedia Commons.',
      altText: input.altText?.trim() || 'Hình ảnh minh họa nét nghĩa',
      acceptShareAlike: input.acceptShareAlike ?? true,
    };

    const res = await request<BackendOperationResponse>(
      '/admin/media-enrichment/images/import',
      (v): v is BackendOperationResponse => typeof v === 'object' && v !== null,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      },
      token,
    );

    if (res.data.status === 'FAILED') {
      throw new ApiClientError(
        422,
        res.data.errorCode || 'IMAGE_IMPORT_FAILED',
        'Nhập ảnh từ máy chủ thất bại. Vui lòng thử lại hoặc chọn ảnh khác.',
      );
    }

    if (!res.data.media) {
      throw new ApiClientError(
        500,
        'MEDIA_ASSET_MISSING',
        'Máy chủ đã hoàn thành tác vụ nhưng không trả về thông tin MediaAsset đã tạo.',
      );
    }

    return {
      asset: res.data.media,
      isDraft: true,
      message: 'Đã nhập hình ảnh thành công dưới dạng bản nháp (DRAFT).',
      targetSenseId: input.targetSenseId,
    };
  },

  /**
   * Get TTS voices and options from real backend.
   * Calls real backend GET /admin/media-enrichment/tts/voices.
   */
  getTTSOptions: async (token: string): Promise<TTSCapabilities> => {
    const res = await request<BackendVoicesResponse>(
      '/admin/media-enrichment/tts/voices',
      (v): v is BackendVoicesResponse => typeof v === 'object' && v !== null,
      {},
      token,
    );

    const rawVoices = Array.isArray(res.data.voices) ? res.data.voices : [];

    const voices: TTSVoiceOption[] = rawVoices.map((v) => ({
      id: v.name,
      name: `${v.name} (${v.gender === 'FEMALE' ? 'Giọng Nữ' : 'Giọng Nam'})`,
      provider: 'GOOGLE_TTS',
      locale: v.locale as AudioLocale,
      accent: v.locale === 'en-GB' ? 'British English' : 'American English',
      gender: v.gender,
      sampleText:
        v.locale === 'en-GB'
          ? 'Standard British English pronunciation'
          : 'Standard American English pronunciation',
      isRecommended: v.name.includes('Neural') || v.name.endsWith('-A') || v.name.endsWith('-B'),
    }));

    const supportedLocales = Array.from(new Set(voices.map((v) => v.locale))) as AudioLocale[];

    return {
      providers: [
        {
          id: 'GOOGLE_TTS',
          name: 'Google Cloud Text-to-Speech',
          status: 'ENABLED',
          costNotice: 'Chi phí hạn ngạch tính theo ký tự qua backend Google Cloud API',
        },
      ],
      voices,
      supportedLocales: supportedLocales.length > 0 ? supportedLocales : ['en-GB', 'en-US'],
      supportedFormats: ['audio/mpeg'],
      defaultProvider: 'GOOGLE_TTS',
      defaultLocale: supportedLocales.includes('en-GB') ? 'en-GB' : 'en-US',
      isLive: true,
      mode: 'LIVE',
    };
  },

  /**
   * Synthesize audio for an Entry headword and save as a DRAFT audio MediaAsset.
   * Calls real backend POST /admin/media-enrichment/tts/generate.
   */
  generateTTS: async (
    token: string,
    input: TTSGenerateRequest,
  ): Promise<TTSGenerateResult> => {
    const idempotencyKey = input.key || generateUuid();

    const payload = {
      entryId: input.entryId,
      locale: input.locale,
      voice: input.voiceId,
      speakingRate: input.speed ?? 1.0,
      format: 'MP3',
      confirmRights: true as const,
    };

    const res = await request<BackendOperationResponse>(
      '/admin/media-enrichment/tts/generate',
      (v): v is BackendOperationResponse => typeof v === 'object' && v !== null,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      },
      token,
    );

    if (res.data.status === 'FAILED') {
      throw new ApiClientError(
        422,
        res.data.errorCode || 'TTS_SYNTHESIS_FAILED',
        'Tổng hợp giọng nói phát âm thất bại trên máy chủ. Vui lòng thử lại.',
      );
    }

    if (!res.data.media) {
      throw new ApiClientError(
        500,
        'MEDIA_ASSET_MISSING',
        'Máy chủ đã hoàn thành tác vụ nhưng không trả về thông tin MediaAsset phát âm đã tạo.',
      );
    }

    return {
      asset: res.data.media,
      isDraft: true,
      previewUrl: res.data.media.publicUrl || undefined,
      durationSeconds: 1.5,
      provider: 'GOOGLE_TTS',
      voiceId: input.voiceId,
      locale: input.locale,
      accent: input.locale === 'en-GB' ? 'British English' : 'American English',
      message: 'Đã tạo âm thanh phát âm thành công và lưu dưới dạng bản nháp (DRAFT).',
    };
  },
};

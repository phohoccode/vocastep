/**
 * VocaStep — Admin Media Enrichment Contracts (Stage 5)
 * Defines typed contracts, guards, and schemas for Licensed Image Discovery
 * and TTS Audio Review & Generation.
 */

import type { AdminMedia } from './admin-types';

// ==========================================
// 1. Image Discovery Types & Interfaces
// ==========================================

export type ImageProviderId =
  | 'OPENVERSE'
  | 'WIKIMEDIA'
  | 'UNSPLASH'
  | 'SYNTHETIC';

export type ImageLicenseType =
  | 'CC0'
  | 'PDM'
  | 'CC_BY'
  | 'CC_BY_SA'
  | 'CC_BY_ND'
  | 'CC_BY_NC'
  | 'RESTRICTED'
  | 'UNKNOWN';

export type ImageRightsStatus =
  | 'ELIGIBLE' // Freely usable (CC0, PDM, CC-BY, CC-BY-SA)
  | 'REVIEW_REQUIRED' // Usable with explicit license verification
  | 'BLOCKED'; // Ineligible for educational commercial use (e.g. Non-commercial/All rights reserved)

export interface ImageCandidate {
  id: string;
  provider: ImageProviderId;
  title: string;
  url: string;
  thumbnailUrl: string;
  originalUrl?: string;
  originalAssetUrl?: string | null;
  sourcePageUrl?: string;
  width?: number;
  height?: number;
  creator?: string;
  creatorUrl?: string;
  license: ImageLicenseType;
  licenseName: string;
  licenseId?: string;
  licenseUrl?: string | null;
  attribution: string;
  attributionText?: string;
  sourceUrl: string;
  rightsStatus: ImageRightsStatus;
  restrictionReason?: string;
  restrictions?: string[];
  verificationStatus?: string;
  mime?: string;
  providerSha1?: string;
  tags?: string[];
}

export interface ImageSearchParams {
  query: string;
  senseId?: string;
  entryId?: string;
  headword?: string;
  meaningVi?: string;
  provider?: ImageProviderId | 'ALL';
  licenseFilter?: 'ALL_APPROVED' | 'CC0_ONLY' | 'CC_BY_SA' | 'ALL';
  page?: number;
  limit?: number;
}

export interface ImageSearchResponse {
  query: string;
  candidates: ImageCandidate[];
  total: number;
  page: number;
  totalPages: number;
  provider: ImageProviderId | 'ALL';
  senseContext?: {
    headword?: string;
    meaningVi?: string;
    definitionEn?: string;
  };
  isLive: boolean;
  mode: 'LIVE' | 'DEV_FIXTURE_ONLY';
  notice?: string;
}

export interface ImageImportRequest {
  candidateId: string;
  provider: ImageProviderId;
  targetSenseId?: string;
  targetEntryId?: string;
  confirmRights: true;
  altText?: string;
  idempotencyKey?: string;
  verificationEvidence?: string;
  acceptShareAlike?: boolean;
}

export interface ImageImportResult {
  asset: AdminMedia;
  isDraft: true;
  message: string;
  targetSenseId?: string;
}

// ==========================================
// 2. TTS Audio Types & Interfaces
// ==========================================

export type TTSProviderId =
  | 'GOOGLE_TTS'
  | 'GOOGLE_CLOUD'
  | 'OPENAI'
  | 'MICROSOFT_EDGE'
  | 'SYNTHETIC';

export type AudioLocale = 'en-GB' | 'en-US' | 'en-AU';

export interface TTSVoiceOption {
  id: string;
  name: string;
  provider: TTSProviderId;
  locale: AudioLocale;
  accent: string;
  gender: 'MALE' | 'FEMALE' | 'NEUTRAL';
  sampleText: string;
  isRecommended?: boolean;
}

export interface TTSCapabilities {
  providers: {
    id: TTSProviderId;
    name: string;
    status: 'ENABLED' | 'DISABLED' | 'MOCK_ONLY';
    costNotice?: string;
  }[];
  voices: TTSVoiceOption[];
  supportedLocales: AudioLocale[];
  supportedFormats: ('audio/mpeg' | 'audio/wav' | 'audio/ogg')[];
  defaultProvider: TTSProviderId;
  defaultLocale: AudioLocale;
  isLive: boolean;
  mode: 'LIVE' | 'DEV_FIXTURE_ONLY';
}

export interface TTSGenerateRequest {
  key: string; // Idempotency UUID
  entryId: string;
  text?: string;
  locale: AudioLocale;
  voiceId: string;
  provider?: TTSProviderId;
  speed?: number; // 0.8 - 1.2, default 1.0
  format?: 'MP3' | 'audio/mpeg' | 'audio/wav' | 'audio/ogg';
  confirmLicense?: boolean;
}

export interface TTSGenerateResult {
  asset: AdminMedia;
  isDraft: true;
  previewUrl?: string;
  durationSeconds?: number;
  provider: TTSProviderId;
  voiceId: string;
  locale: AudioLocale;
  accent: string;
  message: string;
}

// ==========================================
// 3. Overall Capabilities Interface
// ==========================================

export interface MediaEnrichmentCapabilities {
  imageEnabled: boolean;
  ttsEnabled: boolean;
  imageProviders: {
    id: ImageProviderId;
    name: string;
    status: 'ENABLED' | 'DISABLED' | 'MOCK_ONLY';
  }[];
  ttsCapabilities: TTSCapabilities;
  storageConfigured: boolean;
  isLiveBackend: boolean;
  mode: 'LIVE' | 'DEV_FIXTURE_ONLY';
  notice?: string;
}

// ==========================================
// 4. Runtime Guards & Normalizers
// ==========================================

export function isImageCandidate(val: unknown): val is ImageCandidate {
  if (typeof val !== 'object' || val === null) return false;
  const c = val as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.url === 'string' &&
    typeof c.thumbnailUrl === 'string' &&
    typeof c.license === 'string'
  );
}

export function isImageSearchResponse(val: unknown): val is ImageSearchResponse {
  if (typeof val !== 'object' || val === null) return false;
  const r = val as Record<string, unknown>;
  return (
    typeof r.query === 'string' &&
    Array.isArray(r.candidates) &&
    typeof r.total === 'number'
  );
}

export function isTTSGenerateResult(val: unknown): val is TTSGenerateResult {
  if (typeof val !== 'object' || val === null) return false;
  const r = val as Record<string, unknown>;
  return (
    typeof r.asset === 'object' &&
    r.asset !== null &&
    r.isDraft === true &&
    typeof r.voiceId === 'string'
  );
}

export function normalizeLicense(rawLicense?: string): ImageLicenseType {
  if (!rawLicense) return 'UNKNOWN';
  const upper = rawLicense.toUpperCase().trim();
  if (upper.includes('CC0') || upper === 'ZERO') return 'CC0';
  if (upper.includes('PUBLIC DOMAIN') || upper.includes('PDM')) return 'PDM';
  if (upper.includes('BY-NC') || upper.includes('NON-COMMERCIAL') || upper.includes('NONCOMMERCIAL'))
    return 'CC_BY_NC';
  if (upper.includes('BY-ND') || upper.includes('NO-DERIVATIVES')) return 'CC_BY_ND';
  if (upper.includes('BY-SA') || upper.includes('SHARE-ALIKE')) return 'CC_BY_SA';
  if (upper.includes('CC BY') || upper.includes('CC_BY')) return 'CC_BY';
  return 'RESTRICTED';
}

export function formatRestrictionReasons(restrictions?: string[]): string {
  if (!restrictions || restrictions.length === 0) return '';
  const messages: string[] = [];
  for (const r of restrictions) {
    switch (r) {
      case 'UNSUPPORTED_IMAGE':
        messages.push(
          'Định dạng hình ảnh không được hỗ trợ để nhập (hệ thống chỉ chấp nhận PNG, JPEG, WebP; định dạng SVG hoặc tệp thô bị chặn).',
        );
        break;
      case 'LICENSE_BLOCKED':
        messages.push(
          'Giấy phép bản quyền không đủ điều kiện cho mục đích giáo dục hoặc phân phối mở (cấm thương mại hoặc cấm phái sinh).',
        );
        break;
      case 'LICENSE_METADATA_MISMATCH':
        messages.push('Siêu dữ liệu giấy phép từ nhà cung cấp không trùng khớp với URL điều khoản.');
        break;
      case 'CREATOR_MISSING':
        messages.push('Thiếu thông tin tác giả/người sáng tạo trong siêu dữ liệu nguồn.');
        break;
      case 'SHARE_ALIKE':
        messages.push(
          'Giấy phép yêu cầu chia sẻ tương tự (Share-Alike / CC BY-SA) khi phân phối sản phẩm phái sinh.',
        );
        break;
      case 'ADDITIONAL_RIGHTS_REVIEW':
        messages.push('Có điều khoản giới hạn bổ sung từ tác giả/nhà cung cấp cần thẩm định.');
        break;
      case 'SOURCE_AND_PERSONAL_RIGHTS_REVIEW':
        messages.push('Cần thẩm định nguồn gốc và quyền nhân thân/nhãn hiệu trước khi xuất bản.');
        break;
      default:
        messages.push(`Ràng buộc: ${r}`);
    }
  }
  return messages.join(' ');
}

export function isRasterMimeOrUrl(url?: string | null, mime?: string): boolean {
  if (mime) {
    const cleanMime = mime.toLowerCase().trim();
    if (['image/png', 'image/jpeg', 'image/webp'].includes(cleanMime)) return true;
    if (cleanMime === 'image/svg+xml') return false;
  }
  if (!url) return false;
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith('.png') || pathname.endsWith('.jpg') || pathname.endsWith('.jpeg') || pathname.endsWith('.webp')) {
      return true;
    }
    if (pathname.endsWith('.svg')) return false;
  } catch {
    return false;
  }
  return false;
}


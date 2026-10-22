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
  width?: number;
  height?: number;
  creator?: string;
  creatorUrl?: string;
  license: ImageLicenseType;
  licenseName: string;
  licenseUrl?: string;
  attribution: string;
  sourceUrl: string;
  rightsStatus: ImageRightsStatus;
  restrictionReason?: string;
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

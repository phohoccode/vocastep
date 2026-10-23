/**
 * VocaStep — Topic Auto Media Enrichment Contracts & Runtime Type Guards
 * Aligned with backend Codex 07Q specification: docs/STAGE7_07Q_AUTO_MEDIA_BACKEND_API_HANDOFF.md
 */

import { record } from './contracts';

export type AutoMediaMode = 'REUSE' | 'IMAGE_SEARCH' | 'TTS';

export type AutoMediaRunStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'PARTIAL_FAILED'
  | 'FAILED';

export type AutoMediaItemStatus =
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'SKIPPED'
  | 'ATTACHED';

export type AutoMediaItemType = 'IMAGE' | 'AUDIO';

export interface AutoMediaCandidate {
  type: AutoMediaItemType;
  mediaAssetId?: string | null;
  previewUrl?: string | null;
  provider: 'LIBRARY' | 'WIKIMEDIA' | 'GOOGLE_TTS' | string;
  source?: string | null;
  license?: string | null;
  attribution?: string | null;
  rightsStatus?: 'ELIGIBLE' | 'REVIEW_REQUIRED' | 'BLOCKED' | string;
  restrictions?: string[];
  suggestedTarget?: string;
  reviewStatus?: 'APPROVED' | 'DRAFT' | 'ARCHIVED' | string;
  rank?: number;
  reasons?: string[];
}

export interface AutoMediaPlanCounts {
  linkedSenses: number;
  distinctEntries: number;
  alreadyPlayable: number;
  missingImage: number;
  missingAudio: number;
  reusableImage: number;
  reusableAudio: number;
  needsReview: number;
  blocked: number;
  ineligible: number;
}

export interface AutoMediaItem {
  id: string;
  runId?: string;
  type: AutoMediaItemType;
  targetId: string;
  entryId: string;
  senseId?: string | null;
  headword: string;
  meaningVi?: string | null;
  revision: string;
  reasons?: string[];
  eligible: boolean;
  missing: boolean;
  status: AutoMediaItemStatus;
  candidates: AutoMediaCandidate[];
  selectedMediaAssetId?: string | null;
  errorMessage?: string | null;
  attempts?: number;
  existingMediaId?: string | null;
  existingMediaUrl?: string | null;
  updatedAt?: string;
}

export interface AutoMediaPlanResponse {
  revision: string;
  counts: AutoMediaPlanCounts;
  items: AutoMediaItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AutoMediaRunCounts {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  attached: number;
  pending: number;
}

export interface AutoMediaRunSummary {
  id: string;
  topicId: string;
  status: AutoMediaRunStatus;
  modes: AutoMediaMode[];
  revision: string;
  counts: AutoMediaRunCounts;
  ttsConfig?: {
    locale: string;
    voice: string;
    speakingRate: number;
    format: string;
    confirmRights: boolean;
  } | null;
  maxReservedCharacters?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutoMediaRunItemsResponse {
  data: AutoMediaItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface StartAutoMediaRunInput {
  revision: string;
  modes: AutoMediaMode[];
  tts?: {
    locale: string;
    voice: string;
    speakingRate: number;
    format: 'MP3';
    confirmRights: true;
  };
  maxReservedCharacters?: number;
}

export interface AttachAutoMediaItemInput {
  mediaAssetId: string;
  expectedRevision: string;
  expectedExistingMediaId?: string;
}

// ---------------------------------------------------------------------------
// Type Guards
// ---------------------------------------------------------------------------

export function isAutoMediaCandidate(value: unknown): value is AutoMediaCandidate {
  if (!record(value)) return false;
  return (
    (value.type === 'IMAGE' || value.type === 'AUDIO') &&
    typeof value.provider === 'string'
  );
}

export function isAutoMediaPlanCounts(value: unknown): value is AutoMediaPlanCounts {
  if (!record(value)) return false;
  return (
    typeof value.linkedSenses === 'number' &&
    typeof value.distinctEntries === 'number' &&
    typeof value.alreadyPlayable === 'number' &&
    typeof value.missingImage === 'number' &&
    typeof value.missingAudio === 'number'
  );
}

export function isAutoMediaItem(value: unknown): value is AutoMediaItem {
  if (!record(value)) return false;
  return (
    typeof value.id === 'string' &&
    (value.type === 'IMAGE' || value.type === 'AUDIO') &&
    typeof value.targetId === 'string' &&
    typeof value.entryId === 'string' &&
    typeof value.headword === 'string' &&
    typeof value.revision === 'string' &&
    typeof value.eligible === 'boolean' &&
    typeof value.missing === 'boolean' &&
    Array.isArray(value.candidates)
  );
}

export function isAutoMediaPlanResponse(value: unknown): value is AutoMediaPlanResponse {
  if (!record(value)) return false;
  return (
    typeof value.revision === 'string' &&
    isAutoMediaPlanCounts(value.counts) &&
    Array.isArray(value.items) &&
    record(value.meta) &&
    typeof value.meta.page === 'number' &&
    typeof value.meta.limit === 'number'
  );
}

export function isAutoMediaRunSummary(value: unknown): value is AutoMediaRunSummary {
  if (!record(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.topicId === 'string' &&
    typeof value.status === 'string' &&
    Array.isArray(value.modes) &&
    typeof value.revision === 'string' &&
    record(value.counts) &&
    typeof value.counts.total === 'number' &&
    typeof value.counts.processed === 'number'
  );
}

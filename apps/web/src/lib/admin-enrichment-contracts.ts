import { record, arrayOf, type Guard } from './contracts';
import type { CefrCode } from './types';

export type ExtendedCefrCode = CefrCode | 'UNKNOWN';

export type CefrEvidenceType =
  'PROVIDER_EVIDENCE' | 'MANUAL_REVIEW' | 'HEURISTIC_UNVERIFIED';

export type CefrConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'HEURISTIC';

export type LicenseStatus =
  | 'APPROVED_TEST_ONLY'
  | 'APPROVED'
  | 'UNVERIFIED_LICENSE'
  | 'RESTRICTED_LICENSE'
  | 'REJECTED_LICENSE';

export type BackendEnrichmentField =
  | 'headword'
  | 'ipa'
  | 'partOfSpeech'
  | 'definitionEn'
  | 'meaningVi'
  | 'exampleSentence'
  | 'cefrLevel';

export interface BackendEnrichmentRights {
  verification: 'APPROVED' | 'UNVERIFIED' | 'RESTRICTED' | 'REJECTED';
  display: boolean;
  persist: boolean;
  redistribute: boolean;
  commercial: boolean;
  attribution: string;
}

export interface BackendEnrichmentProvenance {
  provider: string;
  dataset: string;
  sourceRef: string;
  fetchedAt: string;
  rights: BackendEnrichmentRights;
  kind: 'provider_evidence' | 'manual_review' | 'heuristic_unverified';
  evidence: string;
}

export interface BackendCandidate {
  id: string;
  providerSenseId: string;
  values: Partial<Record<BackendEnrichmentField, string>>;
  provenance: Partial<
    Record<BackendEnrichmentField, BackendEnrichmentProvenance>
  >;
  unavailable: BackendEnrichmentField[];
  review: 'NEEDS_REVIEW';
}

export interface BackendSuggestionView {
  id: string | null;
  provider: string;
  mode: string;
  target: { topicId: string | null; entryId: string; senseId?: string | null };
  targetHash: string;
  revision: number | null;
  status:
    | 'FETCHING'
    | 'CANDIDATES_AVAILABLE'
    | 'NO_MATCH'
    | 'FAILED'
    | 'ACCEPTED'
    | 'REJECTED';
  expired: boolean;
  failureCode: string | null;
  candidates: BackendCandidate[];
  expiresAt: string | null;
  decisions: unknown[];
  lookupOnly?: boolean;
  requiresTopicForApply?: boolean;
  applyAllowed?: boolean;
  transient?: boolean;
  refreshRequiresLookup?: boolean;
  comparison?: {
    topic: unknown;
    entry: unknown;
    senseIds: string[];
    targetHash: string;
  };
}

export interface FieldEditItem {
  field: BackendEnrichmentField;
  value: string;
  evidence: string;
}

export interface BackendDecisionDto {
  key: string;
  expectedRevision: number;
  expectedTargetHash: string;
  action: 'ACCEPT' | 'EDIT' | 'REJECT';
  candidateId?: string;
  senseId?: string;
  fields: BackendEnrichmentField[];
  overwriteFields: BackendEnrichmentField[];
  edits?: FieldEditItem[];
  confirmSourceRights?: true;
  confirmCefr?: true;
}

export interface BackendDecisionResult {
  suggestionId: string;
  status: 'ACCEPTED' | 'REJECTED';
  revision: number;
  entryId: string;
  senseId: string | null;
  appliedFields: BackendEnrichmentField[];
  mode: string;
}

export interface EnrichmentCefrSuggestion {
  level: ExtendedCefrCode;
  confidence: CefrConfidence;
  evidenceType: CefrEvidenceType;
  note: string;
}

export type ProviderId =
  | 'SYNTHETIC'
  | 'FREE_DICTIONARY'
  | 'OXFORD'
  | 'CAMBRIDGE'
  | 'MERRIAM_WEBSTER'
  | 'EVP'
  | string;

export interface ProviderCapabilityItem {
  id: ProviderId;
  name: string;
  mode: 'SYNTHETIC_TEST_ONLY' | 'LIVE' | 'DISABLED';
  configured: boolean;
  lookupAllowed: boolean;
  applyAllowed: boolean;
  reasonCode:
    | 'READY'
    | 'FEATURE_DISABLED'
    | 'LIVE_LOOKUP_DISABLED'
    | 'MISSING_CREDENTIALS'
    | 'LICENSE_NOT_APPROVED'
    | 'PROVIDER_FORBIDDEN'
    | 'RATE_LIMITED'
    | 'UPSTREAM_UNAVAILABLE'
    | 'MOCK_ONLY'
    | string;
  reasonText?: string;
  requiredEnvVarNames: string[];
  licenseNotice?: string;
  sourceUrl?: string;
}

export interface EnrichmentCapabilities {
  enabled: boolean;
  mode: string;
  fields: string[];
  providers: ProviderCapabilityItem[];
  limits?: {
    candidates?: number;
    concurrent?: number;
    attemptsPerLookup?: number;
    lookupsPerMinute?: number;
  };
}

export interface EnrichmentProvenance {
  provider: string;
  providerName: string;
  datasetVersion?: string;
  sourceUrl?: string;
  retrievedAt: string; // ISO string
  attribution: string;
  license: string;
  licenseStatus: LicenseStatus;
  licenseNotice?: string;
  fieldAttributions?: Record<string, string>;
  isLive?: boolean;
}

export interface EnrichmentCandidate {
  candidateId: string;
  headword: string;
  normalizedHeadword?: string;
  ipa: string | null;
  partOfSpeech: string | null;
  definitionEn: string | null;
  meaningVi: string | null;
  exampleSentence: string | null;
  exampleTranslationVi: string | null;
  cefrSuggestion: EnrichmentCefrSuggestion;
  provenance: EnrichmentProvenance;
  isLive?: boolean;
}

export interface EnrichmentLookupParams {
  headword: string;
  topicId?: string | null;
  entryId?: string;
  senseId?: string;
  targetPos?: string;
  provider?: string;
}

export interface EnrichmentLookupResult {
  query: string;
  suggestionId?: string;
  revision?: number;
  targetHash?: string;
  targetTopicId?: string;
  targetEntryId?: string;
  targetSenseId?: string;
  candidates: EnrichmentCandidate[];
  totalMatches: number;
  retrievedAt: string;
  sourcePolicyNotice: string;
  provider?: string;
  isLive?: boolean;
  isTransient?: boolean;
  lookupOnly?: boolean;
  requiresTopicForApply?: boolean;
}

export interface EnrichmentFieldSelection {
  headword?: boolean;
  ipa?: boolean;
  partOfSpeech?: boolean;
  definitionEn?: boolean;
  meaningVi?: boolean;
  exampleSentence?: boolean;
  exampleTranslationVi?: boolean;
  cefrLevel?: boolean;
}

export interface EnrichmentFieldValues {
  headword?: string;
  ipa?: string | null;
  partOfSpeech?: string | null;
  definitionEn?: string | null;
  meaningVi?: string;
  exampleSentence?: string | null;
  exampleTranslationVi?: string | null;
  cefrLevel?: CefrCode;
}

export interface EnrichmentApplyInput {
  entryId: string;
  topicId?: string;
  senseId?: string;
  candidateId: string;
  provider: string;
  suggestionId?: string;
  revision?: number;
  targetHash?: string;
  selectedFields: EnrichmentFieldSelection;
  appliedValues: EnrichmentFieldValues;
  overwriteFields?: string[];
  manualEvidence?: string;
  attributionNote?: string;
  idempotencyKey?: string;
}

export interface EnrichmentApplyResult {
  success: boolean;
  entryId: string;
  senseId: string;
  appliedFields: string[];
  updatedAt: string;
  status: 'DRAFT';
  publicationUnchanged: true;
}

export interface EnrichmentRejectInput {
  entryId: string;
  topicId?: string;
  senseId?: string;
  candidateId: string;
  provider: string;
  suggestionId?: string;
  revision?: number;
  targetHash?: string;
  reason?: string;
}

export interface EnrichmentRejectResult {
  success: boolean;
  entryId: string;
  candidateId: string;
  recordedAt: string;
}

// Runtime Guards
const text = (v: unknown): v is string => typeof v === 'string';
const nullableText = (v: unknown): v is string | null => v === null || text(v);
const iso = (v: unknown): v is string =>
  text(v) && !Number.isNaN(Date.parse(v));

export const isExtendedCefr = (v: unknown): v is ExtendedCefrCode =>
  ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'UNKNOWN'].includes(
    v as string,
  );

export const isCefrEvidenceType = (v: unknown): v is CefrEvidenceType =>
  ['PROVIDER_EVIDENCE', 'MANUAL_REVIEW', 'HEURISTIC_UNVERIFIED'].includes(
    v as string,
  );

export const isLicenseStatus = (v: unknown): v is LicenseStatus =>
  [
    'APPROVED_TEST_ONLY',
    'APPROVED',
    'UNVERIFIED_LICENSE',
    'RESTRICTED_LICENSE',
    'REJECTED_LICENSE',
  ].includes(v as string);

export const isEnrichmentCefrSuggestion: Guard<EnrichmentCefrSuggestion> = (
  v,
): v is EnrichmentCefrSuggestion =>
  record(v) &&
  isExtendedCefr(v.level) &&
  ['HIGH', 'MEDIUM', 'LOW', 'HEURISTIC'].includes(v.confidence as string) &&
  isCefrEvidenceType(v.evidenceType) &&
  text(v.note);

export const isEnrichmentProvenance: Guard<EnrichmentProvenance> = (
  v,
): v is EnrichmentProvenance =>
  record(v) &&
  text(v.provider) &&
  text(v.providerName) &&
  (v.datasetVersion === undefined || text(v.datasetVersion)) &&
  (v.sourceUrl === undefined || text(v.sourceUrl)) &&
  iso(v.retrievedAt) &&
  text(v.attribution) &&
  text(v.license) &&
  isLicenseStatus(v.licenseStatus) &&
  (v.licenseNotice === undefined || text(v.licenseNotice)) &&
  (v.fieldAttributions === undefined || record(v.fieldAttributions));

export const isEnrichmentCandidate: Guard<EnrichmentCandidate> = (
  v,
): v is EnrichmentCandidate =>
  record(v) &&
  text(v.candidateId) &&
  text(v.headword) &&
  (v.normalizedHeadword === undefined || text(v.normalizedHeadword)) &&
  nullableText(v.ipa) &&
  nullableText(v.partOfSpeech) &&
  nullableText(v.definitionEn) &&
  nullableText(v.meaningVi) &&
  nullableText(v.exampleSentence) &&
  nullableText(v.exampleTranslationVi) &&
  isEnrichmentCefrSuggestion(v.cefrSuggestion) &&
  isEnrichmentProvenance(v.provenance);

export const isBackendCandidate: Guard<BackendCandidate> = (
  v,
): v is BackendCandidate =>
  record(v) &&
  text(v.id) &&
  text(v.providerSenseId) &&
  record(v.values) &&
  record(v.provenance) &&
  Array.isArray(v.unavailable) &&
  v.review === 'NEEDS_REVIEW';

export const isBackendSuggestionView: Guard<BackendSuggestionView> = (
  v,
): v is BackendSuggestionView =>
  record(v) &&
  (v.id === null || text(v.id)) &&
  text(v.provider) &&
  text(v.mode) &&
  record(v.target) &&
  text(v.target.entryId) &&
  (v.target.topicId === null ||
    v.target.topicId === undefined ||
    text(v.target.topicId)) &&
  (v.target.senseId === undefined ||
    v.target.senseId === null ||
    text(v.target.senseId)) &&
  text(v.targetHash) &&
  (v.revision === null || Number.isSafeInteger(v.revision)) &&
  [
    'FETCHING',
    'CANDIDATES_AVAILABLE',
    'NO_MATCH',
    'FAILED',
    'ACCEPTED',
    'REJECTED',
  ].includes(v.status as string) &&
  typeof v.expired === 'boolean' &&
  (v.failureCode === null || text(v.failureCode)) &&
  arrayOf(isBackendCandidate)(v.candidates) &&
  (v.expiresAt === null || iso(v.expiresAt)) &&
  Array.isArray(v.decisions);

export const isBackendDecisionResult: Guard<BackendDecisionResult> = (
  v,
): v is BackendDecisionResult =>
  record(v) &&
  text(v.suggestionId) &&
  ['ACCEPTED', 'REJECTED'].includes(v.status as string) &&
  Number.isSafeInteger(v.revision) &&
  text(v.entryId) &&
  (v.senseId === null || text(v.senseId)) &&
  Array.isArray(v.appliedFields) &&
  text(v.mode);

export const isEnrichmentLookupResult: Guard<EnrichmentLookupResult> = (
  v,
): v is EnrichmentLookupResult =>
  record(v) &&
  text(v.query) &&
  (v.targetEntryId === undefined || text(v.targetEntryId)) &&
  (v.targetSenseId === undefined || text(v.targetSenseId)) &&
  arrayOf(isEnrichmentCandidate)(v.candidates) &&
  Number.isSafeInteger(v.totalMatches) &&
  iso(v.retrievedAt) &&
  text(v.sourcePolicyNotice);

export const isEnrichmentApplyResult: Guard<EnrichmentApplyResult> = (
  v,
): v is EnrichmentApplyResult =>
  record(v) &&
  typeof v.success === 'boolean' &&
  text(v.entryId) &&
  text(v.senseId) &&
  Array.isArray(v.appliedFields) &&
  v.appliedFields.every((f) => typeof f === 'string') &&
  iso(v.updatedAt) &&
  v.status === 'DRAFT' &&
  v.publicationUnchanged === true;

/**
 * Normalizes backend Candidate shape to UI-friendly EnrichmentCandidate
 */
export function normalizeBackendCandidate(
  c: BackendCandidate,
  defaultHeadword = '',
): EnrichmentCandidate {
  const defProvenance =
    c.provenance.definitionEn ?? Object.values(c.provenance)[0];
  const cefrProvenance = c.provenance.cefrLevel;
  const isApproved = defProvenance?.rights?.verification === 'APPROVED';

  return {
    candidateId: c.id,
    headword: c.values.headword ?? defaultHeadword,
    normalizedHeadword:
      c.values.headword?.toLowerCase() ?? defaultHeadword.toLowerCase(),
    ipa: c.values.ipa ?? null,
    partOfSpeech: c.values.partOfSpeech ?? null,
    definitionEn: c.values.definitionEn ?? null,
    meaningVi: c.values.meaningVi ?? null,
    exampleSentence: c.values.exampleSentence ?? null,
    exampleTranslationVi: null,
    cefrSuggestion: {
      level: (c.values.cefrLevel as ExtendedCefrCode) ?? 'UNKNOWN',
      confidence: cefrProvenance?.kind === 'provider_evidence' ? 'HIGH' : 'LOW',
      evidenceType:
        cefrProvenance?.kind === 'provider_evidence'
          ? 'PROVIDER_EVIDENCE'
          : cefrProvenance?.kind === 'manual_review'
            ? 'MANUAL_REVIEW'
            : 'HEURISTIC_UNVERIFIED',
      note:
        cefrProvenance?.evidence ??
        (c.values.cefrLevel
          ? 'Đề xuất CEFR từ nguồn'
          : 'Chưa có thông tin CEFR'),
    },
    provenance: {
      provider: defProvenance?.provider ?? 'SYNTHETIC',
      providerName:
        defProvenance?.provider === 'SYNTHETIC'
          ? 'Synthetic Offline Dictionary (VocaStep Internal)'
          : defProvenance?.provider === 'FREE_DICTIONARY'
            ? 'Free Dictionary API'
            : defProvenance?.provider === 'OXFORD'
              ? 'Oxford Dictionary'
              : defProvenance?.provider === 'MERRIAM_WEBSTER'
                ? 'Merriam-Webster'
                : defProvenance?.provider === 'CAMBRIDGE'
                  ? 'Cambridge Dictionary'
                  : defProvenance?.provider === 'EVP'
                    ? 'English Vocabulary Profile (EVP)'
                    : (defProvenance?.provider ?? 'Unknown Provider'),
      datasetVersion: defProvenance?.dataset,
      sourceUrl: defProvenance?.sourceRef,
      retrievedAt: defProvenance?.fetchedAt ?? new Date().toISOString(),
      attribution: defProvenance?.rights?.attribution ?? 'SYNTHETIC_TEST_ONLY',
      license: isApproved ? 'Approved synthetic license' : 'Unverified License',
      licenseStatus: isApproved ? 'APPROVED_TEST_ONLY' : 'UNVERIFIED_LICENSE',
      licenseNotice: isApproved
        ? 'Dữ liệu synthetic nội bộ được duyệt cho mục đích kiểm thử UI và offline review.'
        : 'CHẶN ÁP DỤNG: Giấy phép nguồn chưa được phê duyệt theo STAGE4_SOURCE_LICENSE_DECISIONS.',
      isLive: defProvenance?.provider !== 'SYNTHETIC',
    },
    isLive: defProvenance?.provider !== 'SYNTHETIC',
  };
}

/**
 * XSS-safe plain text sanitizer.
 * Converts markup (e.g. Cambridge, Oxford or user strings) to clean plain text.
 * Strictly avoids dangerouslySetInnerHTML.
 */
export function sanitizeHtmlToPlainText(
  raw: string | null | undefined,
): string {
  if (!raw) return '';
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes backend GET /admin/enrichments/capabilities payload.
 * Strictly uses server-declared capabilities and providers; never invents fake providers.
 */
export function normalizeCapabilities(raw: unknown): EnrichmentCapabilities {
  const defaultProviders: ProviderCapabilityItem[] = [
    {
      id: 'SYNTHETIC',
      name: 'Synthetic Offline (Mô phỏng nội bộ)',
      mode: 'SYNTHETIC_TEST_ONLY',
      configured: true,
      lookupAllowed: true,
      applyAllowed: true,
      reasonCode: 'READY',
      reasonText: 'Kho từ điển mô phỏng nội bộ phục vụ kiểm thử và review.',
      requiredEnvVarNames: [],
      licenseNotice: 'Được cấp phép kiểm thử nội bộ (Approved Test Only).',
    },
    {
      id: 'FREE_DICTIONARY',
      name: 'Free Dictionary API (Live)',
      mode: 'LIVE',
      configured: true,
      lookupAllowed: true,
      applyAllowed: false,
      reasonCode: 'LICENSE_NOT_APPROVED',
      reasonText:
        'Tra cứu trực tiếp qua mạng khả dụng; không cần API key. Quyền lưu vào DB bị chặn do giấy phép Wiktionary.',
      requiredEnvVarNames: [],
      licenseNotice:
        'Chỉ cho phép tra cứu tham khảo — Chưa duyệt bản quyền lưu trữ vào cơ sở dữ liệu VocaStep.',
    },
    {
      id: 'OXFORD',
      name: 'Oxford Dictionaries API (Live)',
      mode: 'LIVE',
      configured: false,
      lookupAllowed: false,
      applyAllowed: false,
      reasonCode: 'MISSING_CREDENTIALS',
      reasonText:
        'Chưa cấu hình API credentials. Cần thiết lập biến môi trường OXFORD_APP_ID và OXFORD_APP_KEY.',
      requiredEnvVarNames: ['OXFORD_APP_ID', 'OXFORD_APP_KEY'],
      licenseNotice:
        'Yêu cầu hợp đồng thương mại và thỏa thuận phân phối bản quyền với Oxford University Press.',
    },
    {
      id: 'CAMBRIDGE',
      name: 'Cambridge Dictionary API (Live)',
      mode: 'LIVE',
      configured: false,
      lookupAllowed: false,
      applyAllowed: false,
      reasonCode: 'MISSING_CREDENTIALS',
      reasonText:
        'Chưa cấu hình API key. Cần thiết lập biến môi trường CAMBRIDGE_API_KEY trên máy chủ.',
      requiredEnvVarNames: ['CAMBRIDGE_API_KEY'],
      licenseNotice:
        'Yêu cầu thỏa thuận cấp quyền khai thác dữ liệu từ Cambridge University Press.',
    },
  ];

  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      mode: 'SYNTHETIC_TEST_ONLY',
      fields: [
        'headword',
        'ipa',
        'partOfSpeech',
        'definitionEn',
        'meaningVi',
        'exampleSentence',
        'cefrLevel',
      ],
      providers: defaultProviders,
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawProviders = Array.isArray(obj.providers) ? obj.providers : [];

  const providers: ProviderCapabilityItem[] = rawProviders
    .filter(
      (p): p is Record<string, unknown> =>
        typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'string',
    )
    .map((p) => {
      const id = String(p.id).toUpperCase() as ProviderId;
      const def = defaultProviders.find((d) => d.id === id);

      const name =
        typeof p.name === 'string'
          ? p.name
          : typeof p.displayName === 'string'
            ? (p.displayName as string)
            : def?.name || String(p.id);

      const configured =
        typeof p.configured === 'boolean'
          ? p.configured
          : def?.configured ?? false;
      const lookupAllowed =
        typeof p.lookupAllowed === 'boolean'
          ? p.lookupAllowed
          : typeof p.approved === 'boolean'
            ? p.approved
            : def?.lookupAllowed ?? false;
      const applyAllowed =
        typeof p.applyAllowed === 'boolean'
          ? p.applyAllowed
          : def?.applyAllowed ?? false;

      const mode: ProviderCapabilityItem['mode'] =
        p.mode === 'LIVE' || p.mode === 'SYNTHETIC_TEST_ONLY' || p.mode === 'DISABLED'
          ? (p.mode as ProviderCapabilityItem['mode'])
          : def?.mode ?? (configured && lookupAllowed ? 'LIVE' : 'DISABLED');

      const reasonCode =
        typeof p.reasonCode === 'string'
          ? p.reasonCode
          : typeof p.reason === 'string'
            ? (p.reason as string)
            : def?.reasonCode ?? (configured ? 'READY' : 'MISSING_CREDENTIALS');

      const reasonText =
        typeof p.reasonText === 'string'
          ? p.reasonText
          : def?.reasonText;

      const requiredEnvVarNames = Array.isArray(p.requiredEnvVarNames)
        ? (p.requiredEnvVarNames as string[])
        : def?.requiredEnvVarNames ?? [];

      const licenseNotice =
        typeof p.licenseNotice === 'string'
          ? p.licenseNotice
          : def?.licenseNotice;

      return {
        id,
        name,
        mode,
        configured,
        lookupAllowed,
        applyAllowed,
        reasonCode,
        reasonText,
        requiredEnvVarNames,
        licenseNotice,
        sourceUrl: typeof p.sourceUrl === 'string' ? p.sourceUrl : undefined,
      };
    });

  return {
    enabled: Boolean(obj.enabled),
    mode: typeof obj.mode === 'string' ? obj.mode : 'UNKNOWN',
    fields: Array.isArray(obj.fields) ? (obj.fields as string[]) : [],
    providers,
    limits:
      typeof obj.limits === 'object' && obj.limits !== null
        ? (obj.limits as EnrichmentCapabilities['limits'])
        : undefined,
  };
}

/**
 * Stage 4 feature flag: OFF by default.
 * Enabled explicitly in local development, test environments, or when NEXT_PUBLIC_ENABLE_STAGE4_ENRICHMENT='true'.
 */
export function isEnrichmentFeatureEnabled(): boolean {
  if (typeof process === 'undefined') return false;
  if (process.env.NEXT_PUBLIC_ENABLE_STAGE4_ENRICHMENT === 'true') return true;
  if (
    process.env.NODE_ENV === 'test' ||
    process.env.TEST_WORKER_INDEX !== undefined ||
    process.env.PLAYWRIGHT_TEST !== undefined
  )
    return true;
  return false;
}

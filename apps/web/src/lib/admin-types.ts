import type { CefrCode, FieldValidationError } from './types';
import { arrayOf, record, type Guard } from './contracts';

export type AdminTopicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type AdminContentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type AdminMediaType = 'IMAGE' | 'AUDIO';
export type AdminMediaStatus = 'DRAFT' | 'APPROVED' | 'ARCHIVED';

export interface AdminMedia {
  id: string;
  type: AdminMediaType;
  status: AdminMediaStatus;
  publicUrl: string | null;
  storageKey: string | null;
  mimeType: string | null;
  storageProvider?: string | null;
  storageScope?: string | null;
  byteSize?: number | null;
  sha256?: string | null;
  altText: string | null;
  locale: string | null;
  accent: string | null;
  source: string | null;
  attribution: string | null;
  license: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSense {
  id: string;
  entryId: string;
  meaningVi: string;
  cefrLevel: CefrCode;
  status: AdminContentStatus;
  definitionEn: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  exampleTranslationVi: string | null;
  imageMediaId: string | null;
  imageMedia?: AdminMedia | null;
  entry?: AdminEntry;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEntry {
  id: string;
  headword: string;
  normalizedHeadword: string;
  status: AdminContentStatus;
  ipa: string | null;
  pronunciationAudioId: string | null;
  pronunciationAudio?: AdminMedia | null;
  senses?: AdminSense[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminAssociation {
  topicId: string;
  vocabularySenseId: string;
  displayOrder: number;
  note: string | null;
  vocabularySense?: AdminSense;
}

// Entry lists expose four-field sense summaries, not full sense-detail DTOs.
export interface AdminEntrySummary extends Omit<AdminEntry, 'senses'> {
  senses: Pick<AdminSense, 'id' | 'meaningVi' | 'cefrLevel' | 'status'>[];
}

export interface AdminTopic {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cefrLevel: CefrCode;
  status: AdminTopicStatus;
  displayOrder: number;
  publishedAt: string | null;
  coverMediaId: string | null;
  coverMedia?: AdminMedia | null;
  vocabularyCount?: number;
  vocabulary?: AdminAssociation[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminPage<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const text = (value: unknown): value is string => typeof value === 'string';
const nullableText = (value: unknown): value is string | null =>
  value === null || text(value);
const iso = (value: unknown): value is string =>
  text(value) && !Number.isNaN(Date.parse(value));
const cefr = (value: unknown): value is CefrCode =>
  ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(value as string);
const meta: Guard<AdminPage<unknown>['meta']> = (
  value,
): value is AdminPage<unknown>['meta'] =>
  record(value) &&
  Number.isSafeInteger(value.page) &&
  Number.isSafeInteger(value.limit) &&
  Number.isSafeInteger(value.total) &&
  Number.isSafeInteger(value.totalPages);

export const isAdminMedia: Guard<AdminMedia> = (value): value is AdminMedia =>
  record(value) &&
  text(value.id) &&
  ['IMAGE', 'AUDIO'].includes(value.type as string) &&
  ['DRAFT', 'APPROVED', 'ARCHIVED'].includes(value.status as string) &&
  nullableText(value.publicUrl) &&
  nullableText(value.storageKey) &&
  nullableText(value.mimeType) &&
  (value.storageProvider === undefined ||
    nullableText(value.storageProvider)) &&
  (value.storageScope === undefined || nullableText(value.storageScope)) &&
  (value.byteSize === undefined ||
    value.byteSize === null ||
    Number.isSafeInteger(value.byteSize)) &&
  (value.sha256 === undefined || nullableText(value.sha256)) &&
  nullableText(value.altText) &&
  nullableText(value.locale) &&
  nullableText(value.accent) &&
  nullableText(value.source) &&
  nullableText(value.attribution) &&
  nullableText(value.license) &&
  nullableText(value.reviewedById) &&
  (value.reviewedAt === null || iso(value.reviewedAt)) &&
  nullableText(value.rejectionReason) &&
  iso(value.createdAt) &&
  iso(value.updatedAt);

export const isAdminSense: Guard<AdminSense> = (value): value is AdminSense =>
  record(value) &&
  text(value.id) &&
  text(value.entryId) &&
  text(value.meaningVi) &&
  cefr(value.cefrLevel) &&
  ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(value.status as string) &&
  nullableText(value.definitionEn) &&
  nullableText(value.partOfSpeech) &&
  nullableText(value.exampleSentence) &&
  nullableText(value.exampleTranslationVi) &&
  nullableText(value.imageMediaId) &&
  (value.imageMedia === undefined ||
    value.imageMedia === null ||
    isAdminMedia(value.imageMedia)) &&
  (value.entry === undefined ||
    (record(value.entry) &&
      isAdminEntry({ ...value.entry, senses: undefined }))) &&
  iso(value.createdAt) &&
  iso(value.updatedAt);

export const isAdminEntry: Guard<AdminEntry> = (value): value is AdminEntry =>
  record(value) &&
  text(value.id) &&
  text(value.headword) &&
  text(value.normalizedHeadword) &&
  ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(value.status as string) &&
  nullableText(value.ipa) &&
  nullableText(value.pronunciationAudioId) &&
  (value.pronunciationAudio === undefined ||
    value.pronunciationAudio === null ||
    isAdminMedia(value.pronunciationAudio)) &&
  (value.senses === undefined || arrayOf(isAdminSense)(value.senses)) &&
  iso(value.createdAt) &&
  iso(value.updatedAt);

export const isAdminAssociation: Guard<AdminAssociation> = (
  value,
): value is AdminAssociation =>
  record(value) &&
  text(value.topicId) &&
  text(value.vocabularySenseId) &&
  Number.isSafeInteger(value.displayOrder) &&
  nullableText(value.note) &&
  (value.vocabularySense === undefined || isAdminSense(value.vocabularySense));

export const isAdminEntrySummary: Guard<AdminEntrySummary> = (
  value,
): value is AdminEntrySummary =>
  record(value) &&
  isAdminEntry({ ...value, senses: undefined }) &&
  Array.isArray(value.senses) &&
  value.senses.every(
    (sense: unknown) =>
      record(sense) &&
      text(sense.id) &&
      text(sense.meaningVi) &&
      cefr(sense.cefrLevel) &&
      ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(sense.status as string),
  );

export const isAdminTopic: Guard<AdminTopic> = (value): value is AdminTopic =>
  record(value) &&
  text(value.id) &&
  text(value.slug) &&
  text(value.title) &&
  nullableText(value.description) &&
  cefr(value.cefrLevel) &&
  ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(value.status as string) &&
  Number.isSafeInteger(value.displayOrder) &&
  (value.publishedAt === null || iso(value.publishedAt)) &&
  nullableText(value.coverMediaId) &&
  (value.coverMedia === undefined ||
    value.coverMedia === null ||
    isAdminMedia(value.coverMedia)) &&
  (value.vocabularyCount === undefined ||
    Number.isSafeInteger(value.vocabularyCount)) &&
  (value.vocabulary === undefined ||
    arrayOf(isAdminAssociation)(value.vocabulary)) &&
  iso(value.createdAt) &&
  iso(value.updatedAt);

export const isAdminMediaPage: Guard<AdminPage<AdminMedia>> = (
  value,
): value is AdminPage<AdminMedia> =>
  record(value) && meta(value.meta) && arrayOf(isAdminMedia)(value.data);
export const isAdminEntryPage: Guard<AdminPage<AdminEntry>> = (
  value,
): value is AdminPage<AdminEntry> =>
  record(value) && meta(value.meta) && arrayOf(isAdminEntry)(value.data);
export const isAdminTopicPage: Guard<AdminPage<AdminTopic>> = (
  value,
): value is AdminPage<AdminTopic> =>
  record(value) && meta(value.meta) && arrayOf(isAdminTopic)(value.data);

export interface AdminErrorState {
  details: FieldValidationError[];
  requestId?: string;
}

export interface TopicReadinessIssue {
  field: string;
  codes: string[];
  messages: string[];
}

export interface TopicReadinessResult {
  topicId: string;
  status: string;
  published: boolean;
  publishedAt: string | null;
  canPublish: boolean;
  publicationIssues: TopicReadinessIssue[];
  learningReady: boolean;
  learningIssues: TopicReadinessIssue[];
  issuesTruncated: boolean;
  activityTypes: string[];
  checkedAt: string;
}

export const isTopicReadinessIssue: Guard<TopicReadinessIssue> = (
  value,
): value is TopicReadinessIssue =>
  record(value) &&
  typeof value.field === 'string' &&
  Array.isArray(value.codes) &&
  Array.isArray(value.messages);

export const isTopicReadinessResult: Guard<TopicReadinessResult> = (
  value,
): value is TopicReadinessResult =>
  record(value) &&
  typeof value.topicId === 'string' &&
  typeof value.status === 'string' &&
  typeof value.published === 'boolean' &&
  (value.publishedAt === null || typeof value.publishedAt === 'string') &&
  typeof value.canPublish === 'boolean' &&
  Array.isArray(value.publicationIssues) &&
  value.publicationIssues.every(isTopicReadinessIssue) &&
  typeof value.learningReady === 'boolean' &&
  Array.isArray(value.learningIssues) &&
  value.learningIssues.every(isTopicReadinessIssue) &&
  typeof value.issuesTruncated === 'boolean' &&
  Array.isArray(value.activityTypes) &&
  typeof value.checkedAt === 'string';

// Stage 6: Batch Dashboard and Review Queue contracts
export type BatchType = 'IMPORT' | 'ENRICHMENT' | 'MEDIA';

export interface BatchCounts {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  warnings: number;
  pending: number;
  retryable: number;
}

export interface BatchCommand {
  action: 'COMMIT' | 'RETRY_FAILED' | 'REVIEW' | 'RECOVER' | string;
  method: 'POST';
  path: string;
}

export interface BatchSummary {
  id: string;
  type: BatchType;
  ownerId: string;
  source: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  topicId: string | null;
  entryId: string | null;
  senseId: string | null;
  mediaId: string | null;
  errorCode: string | null;
  revision: number | null;
  expiresAt: string | null;
  counts: BatchCounts;
  execution: 'SYNCHRONOUS_WITH_DURABLE_RECEIPTS' | 'SINGLE_PERSISTED_OPERATION';
  detailPath: string;
  itemsPath: string;
  commands: BatchCommand[];
  recovery: string | null;
  policyCheckRequired: boolean;
}

export const isBatchCounts: Guard<BatchCounts> = (
  value,
): value is BatchCounts =>
  record(value) &&
  typeof value.total === 'number' &&
  typeof value.processed === 'number' &&
  typeof value.succeeded === 'number' &&
  typeof value.failed === 'number' &&
  typeof value.skipped === 'number' &&
  typeof value.warnings === 'number' &&
  typeof value.pending === 'number' &&
  typeof value.retryable === 'number';

export const isBatchCommand: Guard<BatchCommand> = (
  value,
): value is BatchCommand =>
  record(value) &&
  typeof value.action === 'string' &&
  value.method === 'POST' &&
  typeof value.path === 'string';

export const isBatchSummary: Guard<BatchSummary> = (
  value,
): value is BatchSummary =>
  record(value) &&
  typeof value.id === 'string' &&
  (value.type === 'IMPORT' ||
    value.type === 'ENRICHMENT' ||
    value.type === 'MEDIA') &&
  typeof value.ownerId === 'string' &&
  typeof value.source === 'string' &&
  typeof value.status === 'string' &&
  typeof value.createdAt === 'string' &&
  typeof value.updatedAt === 'string' &&
  isBatchCounts(value.counts) &&
  typeof value.execution === 'string' &&
  typeof value.detailPath === 'string' &&
  typeof value.itemsPath === 'string' &&
  Array.isArray(value.commands) &&
  typeof value.policyCheckRequired === 'boolean';

export interface EnrichmentProposalCandidate {
  id: string;
  headword?: string;
  meaningVi?: string;
  definitionEn?: string;
  pos?: string;
  partOfSpeech?: string;
  cefrLevel?: string;
  ipa?: string;
  source?: string;
  exampleSentence?: string;
  exampleTranslationVi?: string;
  [key: string]: unknown;
}

export interface EnrichmentTarget {
  topicId?: string | null;
  entryId?: string | null;
  senseId?: string | null;
}

export interface EnrichmentSuggestionDetail {
  id: string;
  provider: string;
  status: string;
  mode?: string;
  providerId?: string;
  licenseStatus?: string;
  applyAllowed?: boolean;
  transient?: boolean;
  target: EnrichmentTarget;
  targetHash: string;
  revision: number;
  expired?: boolean;
  failureCode?: string | null;
  candidates?: EnrichmentProposalCandidate[];
  expiresAt?: string | null;
  decisions?: Array<{
    id: string;
    provenance: unknown;
    result: unknown;
    createdAt: string;
  }>;
  comparison?: unknown;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
  topicId?: string | null;
  entryId?: string | null;
  senseId?: string | null;
}

export const isEnrichmentSuggestionDetail: Guard<EnrichmentSuggestionDetail> = (
  value,
): value is EnrichmentSuggestionDetail =>
  record(value) &&
  typeof value.id === 'string' &&
  typeof value.provider === 'string' &&
  typeof value.status === 'string' &&
  typeof value.revision === 'number' &&
  typeof value.targetHash === 'string' &&
  record(value.target) &&
  (value.target.topicId === null ||
    typeof value.target.topicId === 'string' ||
    value.target.topicId === undefined) &&
  (value.target.entryId === null ||
    typeof value.target.entryId === 'string' ||
    value.target.entryId === undefined) &&
  (value.target.senseId === null ||
    typeof value.target.senseId === 'string' ||
    value.target.senseId === undefined);

export interface EnrichmentDecisionResult {
  suggestionId: string;
  status: string;
  revision: number;
  entryId?: string | null;
  senseId?: string | null;
  appliedFields?: string[];
  mode?: string;
}

export const isEnrichmentDecisionResult: Guard<EnrichmentDecisionResult> = (
  value,
): value is EnrichmentDecisionResult =>
  record(value) &&
  typeof value.suggestionId === 'string' &&
  typeof value.status === 'string' &&
  typeof value.revision === 'number';

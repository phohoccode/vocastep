import { record, type Guard } from './contracts';

export type ImportFormat = 'CSV' | 'JSON';

export interface ImportDiagnostic {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
  stage: 'VALIDATE' | 'COMMIT';
  retryable: boolean;
}

export interface ImportCandidate {
  headword?: string;
  meaningVi?: string;
  cefrLevel?: string;
  ipa?: string;
  partOfSpeech?: string;
  definitionEn?: string;
  exampleSentence?: string;
  exampleTranslationVi?: string;
  [key: string]: string | undefined;
}

export interface ImportPreviewRow {
  id?: string;
  clientRowId: string;
  rowNumber: number;
  candidate: ImportCandidate;
  diagnostics: ImportDiagnostic[];
  existing?: {
    entryId: string;
    senseIds: string[];
  } | null;
  status: 'INVALID' | 'NEEDS_REVIEW' | 'READY';
}

export interface ImportSummary {
  total: number;
  valid: number;
  warnings: number;
  invalid: number;
  duplicates: number;
}

export interface ImportPreviewResult {
  inputHash: string;
  previewHash: string;
  policyVersion: string;
  summary: ImportSummary;
  rows: ImportPreviewRow[];
  truncated: boolean;
  status: 'NEEDS_REVIEW' | 'PREVIEW_READY';
}

export interface ImportBatchCreatedResult extends ImportPreviewResult {
  batchId: string;
  revision: 1;
  statusUrl: string;
  rows: (ImportPreviewRow & { id: string })[];
}

export interface ImportBatchView {
  batchId: string;
  status:
    | 'NEEDS_REVIEW'
    | 'PREVIEW_READY'
    | 'RUNNING'
    | 'SUCCEEDED'
    | 'PARTIAL_FAILED'
    | 'FAILED';
  phase: 'VALIDATE' | 'COMMIT';
  revision: number;
  previewHash: string;
  policyVersion: string;
  counts: {
    totalRows: number;
    COMMITTED_DRAFT?: number;
    REUSED?: number;
    SKIPPED?: number;
    FAILED?: number;
    QUEUED?: number;
    INVALID?: number;
    NEEDS_REVIEW?: number;
    READY?: number;
    [status: string]: number | undefined;
  };
  progress: {
    selectedRows: number;
    settledRows: number;
  };
  topicId: string | null;
  mediaStatus: string;
  allowedActions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ImportActionRowResult {
  id: string;
  rowNumber: number;
  status: string;
  diagnostics: ImportDiagnostic[];
  result?: {
    entryId?: string;
    senseId?: string;
    topicId?: string;
    associationCreated?: boolean;
    entryCreated?: boolean;
  } | null;
  retryable?: boolean;
}

export interface ImportActionResult extends ImportBatchView {
  rows: ImportActionRowResult[];
}

export interface ImportPersistedRow {
  id: string;
  clientRowId: string;
  rowNumber: number;
  revision: number;
  status: string;
  candidate: ImportCandidate;
  diagnostics: ImportDiagnostic[];
  decision?: unknown;
  result?: {
    entryId?: string;
    senseId?: string;
    topicId?: string;
    associationCreated?: boolean;
    entryCreated?: boolean;
  } | null;
  attempts: number;
  retryable: boolean;
}

// DTO Input types
export interface SourceDeclarationInput {
  kind: 'SELF_AUTHORED';
  provider: string;
  attribution?: string;
}

export interface ImportTargetInput {
  topicId?: string;
  newTopic?: {
    slug: string;
    title: string;
    description: string;
    cefrLevel: string;
    displayOrder?: number;
  };
}

export interface ImportInputPayload {
  format: 'CSV' | 'JSON';
  csv?: string;
  rows?: Record<string, unknown>[];
}

export interface PreviewImportInput {
  schemaVersion: 1;
  input: ImportInputPayload;
  target: ImportTargetInput;
  sourceDeclaration: SourceDeclarationInput;
  duplicatePolicy: 'REVIEW';
}

export interface ImportDecisionInput {
  rowId: string;
  action: 'CREATE' | 'REUSE' | 'SKIP';
  entryId?: string;
  senseId?: string;
  reason?: string;
  confirmSourceRights?: true;
  confirmCefr?: true;
  confirmedFields?: string[];
}

export interface CommitImportInput {
  expectedRevision: number;
  previewHash: string;
  decisions: ImportDecisionInput[];
}

export interface RetryImportInput {
  expectedRevision: number;
  rowIds: string[];
}

// Runtime Guards
export const isImportDiagnostic: Guard<ImportDiagnostic> = (
  value,
): value is ImportDiagnostic =>
  record(value) &&
  typeof value.field === 'string' &&
  typeof value.code === 'string' &&
  typeof value.message === 'string' &&
  (value.severity === 'ERROR' || value.severity === 'WARNING') &&
  (value.stage === 'VALIDATE' || value.stage === 'COMMIT') &&
  typeof value.retryable === 'boolean';

export const isImportCandidate: Guard<ImportCandidate> = (
  value,
): value is ImportCandidate => record(value);

export const isImportPreviewRow: Guard<ImportPreviewRow> = (
  value,
): value is ImportPreviewRow =>
  record(value) &&
  (value.id === undefined || typeof value.id === 'string') &&
  typeof value.clientRowId === 'string' &&
  typeof value.rowNumber === 'number' &&
  isImportCandidate(value.candidate) &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.every(isImportDiagnostic) &&
  (value.status === 'INVALID' ||
    value.status === 'NEEDS_REVIEW' ||
    value.status === 'READY');

export const isImportSummary: Guard<ImportSummary> = (
  value,
): value is ImportSummary =>
  record(value) &&
  typeof value.total === 'number' &&
  typeof value.valid === 'number' &&
  typeof value.warnings === 'number' &&
  typeof value.invalid === 'number' &&
  typeof value.duplicates === 'number';

export const isImportPreviewResult: Guard<ImportPreviewResult> = (
  value,
): value is ImportPreviewResult =>
  record(value) &&
  typeof value.inputHash === 'string' &&
  typeof value.previewHash === 'string' &&
  typeof value.policyVersion === 'string' &&
  isImportSummary(value.summary) &&
  Array.isArray(value.rows) &&
  value.rows.every(isImportPreviewRow) &&
  typeof value.truncated === 'boolean' &&
  (value.status === 'NEEDS_REVIEW' || value.status === 'PREVIEW_READY');

export const isImportBatchCreatedResult: Guard<ImportBatchCreatedResult> = (
  value,
): value is ImportBatchCreatedResult =>
  isImportPreviewResult(value) &&
  typeof (value as ImportBatchCreatedResult).batchId === 'string' &&
  (value as ImportBatchCreatedResult).revision === 1 &&
  typeof (value as ImportBatchCreatedResult).statusUrl === 'string';

export const isImportBatchView: Guard<ImportBatchView> = (
  value,
): value is ImportBatchView =>
  record(value) &&
  typeof value.batchId === 'string' &&
  typeof value.status === 'string' &&
  (value.phase === 'VALIDATE' || value.phase === 'COMMIT') &&
  typeof value.revision === 'number' &&
  typeof value.previewHash === 'string' &&
  typeof value.policyVersion === 'string' &&
  record(value.counts) &&
  typeof value.counts.totalRows === 'number' &&
  record(value.progress) &&
  typeof value.progress.selectedRows === 'number' &&
  typeof value.progress.settledRows === 'number' &&
  (value.topicId === null || typeof value.topicId === 'string') &&
  typeof value.mediaStatus === 'string' &&
  Array.isArray(value.allowedActions) &&
  typeof value.createdAt === 'string' &&
  typeof value.updatedAt === 'string';

export const isImportActionRowResult: Guard<ImportActionRowResult> = (
  value,
): value is ImportActionRowResult =>
  record(value) &&
  typeof value.id === 'string' &&
  typeof value.rowNumber === 'number' &&
  typeof value.status === 'string' &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.every(isImportDiagnostic);

export const isImportActionResult: Guard<ImportActionResult> = (
  value,
): value is ImportActionResult =>
  isImportBatchView(value) &&
  Array.isArray((value as ImportActionResult).rows) &&
  (value as ImportActionResult).rows.every(isImportActionRowResult);

export const isImportPersistedRow: Guard<ImportPersistedRow> = (
  value,
): value is ImportPersistedRow =>
  record(value) &&
  typeof value.id === 'string' &&
  typeof value.clientRowId === 'string' &&
  typeof value.rowNumber === 'number' &&
  typeof value.revision === 'number' &&
  typeof value.status === 'string' &&
  isImportCandidate(value.candidate) &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.every(isImportDiagnostic) &&
  typeof value.attempts === 'number' &&
  typeof value.retryable === 'boolean';

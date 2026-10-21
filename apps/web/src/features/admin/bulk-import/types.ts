export type {
  ImportFormat,
  ImportDiagnostic,
  ImportCandidate,
  ImportPreviewRow,
  ImportSummary,
  ImportPreviewResult,
  ImportBatchCreatedResult,
  ImportBatchView,
  ImportActionRowResult,
  ImportActionResult,
  ImportPersistedRow,
  SourceDeclarationInput,
  ImportTargetInput,
  ImportInputPayload,
  PreviewImportInput,
  ImportDecisionInput,
  CommitImportInput,
  RetryImportInput,
} from '@/lib/admin-import-contracts';

export type ImportFormatType = 'CSV' | 'JSON';
export type ImportTargetType = 'NEW_TOPIC' | 'EXISTING_TOPIC';
export type RowFilterType =
  | 'ALL'
  | 'READY'
  | 'NEEDS_REVIEW'
  | 'INVALID'
  | 'DUPLICATE';

export interface BulkImportState {
  format: ImportFormatType;
  targetType: ImportTargetType;
  topicId: string;
  newTopic: {
    title: string;
    slug: string;
    cefrLevel: string;
    description: string;
  };
  sourceDeclaration: {
    provider: string;
    attribution: string;
  };
  csvText: string;
  jsonText: string;
  fileName: string;
  fileSizeBytes: number;
}

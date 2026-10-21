import { ApiClientError } from '@/lib/api-client';
import type { CefrCode } from '@/lib/types';
import type {
  ImportActionRowResult,
  ImportDecisionInput,
  ImportFormatType,
  ImportPersistedRow,
  ImportPreviewRow,
  ImportTargetType,
  PreviewImportInput,
  RowFilterType,
} from './types';

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
export const MAX_DATA_ROWS = 1000;
export const MAX_COMMIT_DECISIONS = 100;
export const PAGE_SIZE = 50;
export type ImportRow = ImportPreviewRow | ImportPersistedRow;
export type RowDecisions = Record<
  number,
  { action: 'CREATE' | 'REUSE' | 'SKIP'; reason?: string }
>;
export interface ImportSourceConfig {
  format: ImportFormatType;
  targetType: ImportTargetType;
  sourceText: string;
  selectedTopicId: string;
  newTopicTitle: string;
  newTopicSlug: string;
  newTopicDesc: string;
  newTopicLevel: CefrCode;
  provider: string;
  attribution: string;
}
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildImportPreviewPayload({
  format,
  targetType,
  sourceText,
  selectedTopicId,
  newTopicTitle,
  newTopicSlug,
  newTopicDesc,
  newTopicLevel,
  provider,
  attribution,
}: ImportSourceConfig): PreviewImportInput {
  let parsedInput: {
    format: ImportFormatType;
    csv?: string;
    rows?: Record<string, unknown>[];
  };

  if (format === 'CSV') {
    parsedInput = {
      format: 'CSV',
      csv: sourceText,
    };
  } else {
    let rows: Record<string, unknown>[] = [];
    try {
      const parsed: unknown = JSON.parse(sourceText);
      if (Array.isArray(parsed)) {
        rows = parsed;
      } else if (parsed && Array.isArray((parsed as { rows?: unknown }).rows)) {
        rows = (parsed as { rows: Record<string, unknown>[] }).rows;
      } else {
        throw new Error('JSON phải là một mảng các đối tượng từ vựng.');
      }
    } catch (err) {
      throw new ApiClientError(
        400,
        'INVALID_JSON',
        err instanceof Error
          ? err.message
          : 'Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại.',
      );
    }
    if (rows.length > MAX_DATA_ROWS) {
      throw new ApiClientError(
        413,
        'ROW_LIMIT',
        `Số lượng dòng (${rows.length}) vượt quá giới hạn tối đa ${MAX_DATA_ROWS} dòng dữ liệu.`,
      );
    }
    parsedInput = {
      format: 'JSON',
      rows,
    };
  }

  return {
    schemaVersion: 1,
    input: parsedInput,
    target:
      targetType === 'NEW_TOPIC'
        ? {
            newTopic: {
              title: newTopicTitle.trim(),
              slug: newTopicSlug.trim(),
              description: newTopicDesc.trim(),
              cefrLevel: newTopicLevel,
            },
          }
        : {
            topicId: selectedTopicId,
          },
    sourceDeclaration: {
      kind: 'SELF_AUTHORED',
      provider: provider.trim() || 'VocaStep Editorial Team',
      attribution: attribution.trim() || undefined,
    },
    duplicatePolicy: 'REVIEW',
  };
}
export function initializeImportDecisions(
  prev: RowDecisions,
  rows: ImportRow[],
): RowDecisions {
  const updated = { ...prev };
  for (const row of rows) {
    if (updated[row.rowNumber]) continue;
    if (row.status === 'INVALID') {
      updated[row.rowNumber] = {
        action: 'SKIP',
        reason: 'Dòng có lỗi xác thực',
      };
    } else if (
      'existing' in row &&
      row.existing &&
      row.existing.senseIds &&
      row.existing.senseIds.length > 0
    ) {
      updated[row.rowNumber] = { action: 'REUSE' };
    } else {
      updated[row.rowNumber] = { action: 'CREATE' };
    }
  }
  return updated;
}
export function filterImportRows(
  activeRows: ImportRow[],
  statusFilter: RowFilterType,
): ImportRow[] {
  if (activeRows.length === 0) return [];
  switch (statusFilter) {
    case 'READY':
      return activeRows.filter((r) => r.status === 'READY');
    case 'NEEDS_REVIEW':
      return activeRows.filter((r) => r.status === 'NEEDS_REVIEW');
    case 'INVALID':
      return activeRows.filter((r) => r.status === 'INVALID');
    case 'DUPLICATE':
      return activeRows.filter((r) =>
        r.diagnostics.some((d) =>
          ['DUPLICATE_IN_FILE', 'SENSE_EXISTS', 'ENTRY_EXISTS'].includes(
            d.code,
          ),
        ),
      );
    case 'ALL':
    default:
      return activeRows;
  }
}
export function paginateImportRows(
  rows: ImportRow[],
  page: number,
): ImportRow[] {
  const startIndex = (page - 1) * PAGE_SIZE;
  return rows.slice(startIndex, startIndex + PAGE_SIZE);
}
export function getImportDecisionStats(
  activeRows: ImportRow[],
  rowDecisions: RowDecisions,
) {
  if (activeRows.length === 0)
    return { create: 0, reuse: 0, skip: 0, invalidCount: 0 };
  let create = 0;
  let reuse = 0;
  let skip = 0;
  let invalidCount = 0;

  for (const row of activeRows) {
    if (row.status === 'INVALID') {
      invalidCount++;
      skip++;
      continue;
    }
    const dec = rowDecisions[row.rowNumber]?.action ?? 'CREATE';
    if (dec === 'CREATE') create++;
    else if (dec === 'REUSE') reuse++;
    else skip++;
  }

  return { create, reuse, skip, invalidCount };
}
export function buildImportDecisions(
  allServerRows: ImportRow[],
  rowDecisions: RowDecisions,
): ImportDecisionInput[] {
  const commitDecisions: ImportDecisionInput[] = [];

  for (const serverRow of allServerRows) {
    const userDecision = rowDecisions[serverRow.rowNumber] ?? {
      action: serverRow.status === 'INVALID' ? 'SKIP' : 'CREATE',
    };

    const serverId = 'id' in serverRow && serverRow.id ? serverRow.id : '';
    if (!serverId) continue;

    if (serverRow.status === 'INVALID' || userDecision.action === 'SKIP') {
      commitDecisions.push({
        rowId: serverId,
        action: 'SKIP',
        reason: userDecision.reason || 'Bỏ qua dòng này',
      });
      continue;
    }

    // Get confirmed fields from candidate
    const confirmedFields = Object.keys(serverRow.candidate);

    if (userDecision.action === 'REUSE') {
      commitDecisions.push({
        rowId: serverId,
        action: 'REUSE',
        entryId:
          'existing' in serverRow ? serverRow.existing?.entryId : undefined,
        senseId:
          'existing' in serverRow
            ? serverRow.existing?.senseIds?.[0]
            : undefined,
        confirmSourceRights: true,
        confirmCefr: true,
        confirmedFields,
      });
    } else {
      commitDecisions.push({
        rowId: serverId,
        action: 'CREATE',
        entryId:
          'existing' in serverRow ? serverRow.existing?.entryId : undefined,
        confirmSourceRights: true,
        confirmCefr: true,
        confirmedFields,
      });
    }
  }

  return commitDecisions;
}
export function toImportActionRows(
  rows: ImportPersistedRow[],
): ImportActionRowResult[] {
  return rows.map((r) => ({
    id: r.id,
    rowNumber: r.rowNumber,
    status: r.status,
    diagnostics: r.diagnostics,
    result: r.result,
    retryable: r.retryable,
  }));
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { invalid } from '../admin/content-errors';
import { ResponsePayload } from '../common/http/api-response';
import { BatchQueryDto, type BatchParamDto } from './batch.dto';
import {
  BatchRepository,
  type BatchRecord,
  type ImportCounts,
} from './batch.repository';

export function batchSummary(row: BatchRecord, aggregate?: ImportCounts) {
  const counts =
    row.type === 'IMPORT'
      ? {
          total: Number(aggregate?.total ?? 0),
          succeeded: Number(aggregate?.succeeded ?? 0),
          failed: Number(aggregate?.failed ?? 0),
          skipped: Number(aggregate?.skipped ?? 0),
          warnings: Number(aggregate?.warnings ?? 0),
          retryable: Number(aggregate?.retryable ?? 0),
        }
      : {
          total: 1,
          succeeded: Number(['SUCCEEDED', 'ACCEPTED'].includes(row.status)),
          failed: Number(row.status === 'FAILED'),
          skipped: Number(['NO_MATCH', 'REJECTED'].includes(row.status)),
          warnings: 0,
          retryable: 0,
        };
  const processed = counts.succeeded + counts.failed + counts.skipped;
  const base = '/api/v1/admin';
  const detailPath =
    row.type === 'IMPORT'
      ? `${base}/content-imports/${row.id}`
      : row.type === 'ENRICHMENT'
        ? `${base}/enrichments/${row.id}`
        : `${base}/media-enrichment/operations/${row.id}`;
  const commands: { action: string; method: 'POST'; path: string }[] = [];
  if (row.type === 'IMPORT') {
    if (['PREVIEW_READY', 'NEEDS_REVIEW'].includes(row.status))
      commands.push({
        action: 'COMMIT',
        method: 'POST',
        path: `${base}/batches/IMPORT/${row.id}/commit`,
      });
    else if (row.status !== 'RUNNING' && counts.retryable)
      commands.push({
        action: 'RETRY_FAILED',
        method: 'POST',
        path: `${base}/batches/IMPORT/${row.id}/retry`,
      });
  }
  if (
    row.type === 'ENRICHMENT' &&
    row.status === 'CANDIDATES_AVAILABLE' &&
    row.expiresAt &&
    row.expiresAt > new Date()
  )
    commands.push({
      action: 'REVIEW',
      method: 'POST',
      path: `${detailPath}/decide`,
    });
  if (row.type === 'MEDIA' && ['FAILED', 'UNKNOWN'].includes(row.status))
    commands.push({
      action: 'RECOVER',
      method: 'POST',
      path: `${detailPath}/retry`,
    });
  // Review/paid retry availability must be rechecked by the existing policy endpoint.
  return {
    ...row,
    counts: { ...counts, processed, pending: counts.total - processed },
    execution:
      row.type === 'IMPORT'
        ? 'SYNCHRONOUS_WITH_DURABLE_RECEIPTS'
        : 'SINGLE_PERSISTED_OPERATION',
    detailPath,
    itemsPath: row.type === 'IMPORT' ? `${detailPath}/rows` : detailPath,
    commands,
    recovery:
      row.type === 'IMPORT' && row.status === 'RUNNING'
        ? 'RESUME_ORIGINAL_KEY_AND_BODY_AFTER_LEASE'
        : row.type === 'MEDIA'
          ? row.source === 'TTS'
            ? 'FINALIZE_EXISTING_BYTES_ONLY'
            : 'FINALIZE_OR_RETRY_SAME_SOURCE'
          : row.type === 'ENRICHMENT' && row.status === 'FETCHING'
            ? 'REPLAY_ORIGINAL_LOOKUP_KEY'
            : null,
    policyCheckRequired: row.type !== 'IMPORT',
  };
}
@Injectable()
export class BatchService {
  constructor(private readonly repository: BatchRepository) {}
  async list(actor: string, query: BatchQueryDto) {
    for (const field of ['from', 'to'] as const) {
      const value = query[field];
      if (
        value &&
        (!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
          !Number.isFinite(Date.parse(value)))
      )
        invalid(
          field,
          'utcTimestampRequired',
          'Provide an ISO timestamp with timezone.',
        );
    }
    if (query.from && query.to && new Date(query.from) >= new Date(query.to))
      invalid('to', 'invalidDateRange', 'The end must be after the start.');
    const result = await this.repository.list(actor, query);
    const counts = new Map(result.counts.map((row) => [row.batchId, row]));
    return new ResponsePayload(
      result.records.map((row) => batchSummary(row, counts.get(row.id))),
      {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / query.limit),
      },
    );
  }
  async get(actor: string, params: BatchParamDto) {
    const result = await this.repository.list(
      actor,
      new BatchQueryDto(),
      params,
    );
    const row = result.records[0];
    if (!row) throw new NotFoundException();
    return batchSummary(row, result.counts[0]);
  }
}

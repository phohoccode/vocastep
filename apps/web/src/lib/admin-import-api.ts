import { request, ApiClientError } from './api-client';
import { arrayOf } from './contracts';
import {
  isImportPreviewResult,
  isImportBatchCreatedResult,
  isImportBatchView,
  isImportActionResult,
  isImportPersistedRow,
  type PreviewImportInput,
  type CommitImportInput,
  type RetryImportInput,
  type ImportPreviewResult,
  type ImportBatchCreatedResult,
  type ImportBatchView,
  type ImportActionResult,
  type ImportPersistedRow,
} from './admin-import-contracts';
import type { AdminPage, BatchSummary, BatchType } from './admin-types';
import { isBatchSummary } from './admin-types';

const id = (value: string) => {
  if (!/^[A-Za-z0-9_-]{1,30}$/.test(value))
    throw new ApiClientError(404, 'NOT_FOUND', 'Mã định danh không hợp lệ.');
  return encodeURIComponent(value);
};

export const adminImportApi = {
  preview: (token: string, input: PreviewImportInput) =>
    request<ImportPreviewResult>(
      '/admin/content-imports/preview',
      isImportPreviewResult,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token,
    ),

  create: (token: string, input: PreviewImportInput, idempotencyKey: string) =>
    request<ImportBatchCreatedResult>(
      '/admin/content-imports',
      isImportBatchCreatedResult,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      },
      token,
    ),

  batches: async (
    token: string,
    query: {
      page?: number;
      limit?: number;
      type?: BatchType;
      status?: string;
      search?: string;
      from?: string;
      to?: string;
      sort?: 'createdAt' | 'updatedAt';
      order?: 'asc' | 'desc';
    } = {},
  ): Promise<AdminPage<BatchSummary>> => {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    params.set('limit', String(safeLimit));
    if (query.type) params.set('type', query.type);
    if (query.status) params.set('status', query.status);
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.sort) params.set('sort', query.sort);
    if (query.order) params.set('order', query.order);
    const result = await request<BatchSummary[]>(
      `/admin/batches?${params}`,
      arrayOf(isBatchSummary),
      {},
      token,
    );
    if (!result.meta)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Thiếu thông tin phân trang từ máy chủ.',
      );
    return {
      data: result.data,
      meta: result.meta,
    };
  },

  getBatch: (token: string, type: BatchType, batchId: string) =>
    request<BatchSummary>(
      `/admin/batches/${type}/${id(batchId)}`,
      isBatchSummary,
      {},
      token,
    ),

  get: (token: string, batchId: string) =>
    request<ImportBatchView>(
      `/admin/content-imports/${id(batchId)}`,
      isImportBatchView,
      {},
      token,
    ),

  rows: async (
    token: string,
    batchId: string,
    query: {
      page?: number;
      limit?: number;
      status?: string;
      retryable?: boolean;
    } = {},
  ): Promise<AdminPage<ImportPersistedRow>> => {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    params.set('limit', String(safeLimit));
    if (query.status) params.set('status', query.status);
    if (typeof query.retryable === 'boolean')
      params.set('retryable', String(query.retryable));
    const result = await request<ImportPersistedRow[]>(
      `/admin/content-imports/${id(batchId)}/rows?${params}`,
      arrayOf(isImportPersistedRow),
      {},
      token,
    );
    if (!result.meta)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Thiếu thông tin phân trang cho danh sách dòng.',
      );
    return { data: result.data, meta: result.meta };
  },

  fetchAllRetryableRowIds: async (
    token: string,
    batchId: string,
  ): Promise<string[]> => {
    let currentPage = 1;
    let totalPages = 1;
    const allIds: string[] = [];

    while (currentPage <= totalPages) {
      const pageRes = await adminImportApi.rows(token, batchId, {
        page: currentPage,
        limit: 50,
        status: 'FAILED',
        retryable: true,
      });

      for (const row of pageRes.data) {
        if (row.retryable && row.status === 'FAILED' && row.attempts < 3) {
          allIds.push(row.id);
        }
      }

      totalPages = pageRes.meta.totalPages || 1;
      currentPage += 1;
      if (currentPage > 20) break; // Bounded safety cap (1000 rows max)
    }

    return Array.from(new Set(allIds));
  },

  commit: (
    token: string,
    batchId: string,
    input: CommitImportInput,
    idempotencyKey: string,
  ) =>
    request<ImportActionResult>(
      `/admin/content-imports/${id(batchId)}/commit`,
      isImportActionResult,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      },
      token,
    ),

  strictCommit: (
    token: string,
    batchId: string,
    input: CommitImportInput,
    idempotencyKey: string,
  ) =>
    request<ImportActionResult>(
      `/admin/batches/IMPORT/${id(batchId)}/commit`,
      isImportActionResult,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      },
      token,
    ),

  retry: (
    token: string,
    batchId: string,
    input: RetryImportInput,
    idempotencyKey: string,
  ) =>
    request<ImportActionResult>(
      `/admin/content-imports/${id(batchId)}/retry`,
      isImportActionResult,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      },
      token,
    ),

  strictRetry: (
    token: string,
    batchId: string,
    input: RetryImportInput,
    idempotencyKey: string,
  ) =>
    request<ImportActionResult>(
      `/admin/batches/IMPORT/${id(batchId)}/retry`,
      isImportActionResult,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      },
      token,
    ),

  retryRow: (
    token: string,
    batchId: string,
    rowId: string,
    expectedRevision: number,
    idempotencyKey: string,
  ) =>
    adminImportApi.retry(
      token,
      batchId,
      {
        expectedRevision,
        rowIds: [rowId],
      },
      idempotencyKey,
    ),
};

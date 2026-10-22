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
import type { AdminPage } from './admin-types';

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
    query: { page?: number; limit?: number; status?: string; search?: string } = {},
  ): Promise<AdminPage<ImportBatchView>> => {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    params.set('limit', String(safeLimit));
    if (query.status) params.set('status', query.status);
    if (query.search?.trim()) params.set('search', query.search.trim());
    const result = await request<ImportBatchView[]>(
      `/admin/content-imports?${params}`,
      arrayOf(isImportBatchView),
      {},
      token,
    );
    return {
      data: result.data,
      meta: result.meta ?? {
        page: query.page ?? 1,
        limit: safeLimit,
        total: result.data.length,
        totalPages: Math.ceil(result.data.length / safeLimit) || 1,
      },
    };
  },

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
    query: { page?: number; limit?: number } = {},
  ): Promise<AdminPage<ImportPersistedRow>> => {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    params.set('limit', String(safeLimit));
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

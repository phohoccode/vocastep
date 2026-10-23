/**
 * VocaStep — Topic Auto Media API Client
 * Wraps backend endpoints defined in docs/STAGE7_07Q_AUTO_MEDIA_BACKEND_API_HANDOFF.md
 */

import { request, ApiClientError } from './api-client';
import { arrayOf } from './contracts';
import {
  isAutoMediaPlanResponse,
  isAutoMediaRunSummary,
  isAutoMediaItem,
  type AutoMediaPlanResponse,
  type AutoMediaRunSummary,
  type AutoMediaItem,
  type AutoMediaRunItemsResponse,
  type StartAutoMediaRunInput,
  type AttachAutoMediaItemInput,
} from './topic-auto-media-contracts';

const safeId = (val: string): string => {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(val)) {
    throw new ApiClientError(404, 'NOT_FOUND', 'Mã định danh không hợp lệ.');
  }
  return encodeURIComponent(val);
};

const generateUuid = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const topicAutoMediaApi = {
  /**
   * Fetch topic media coverage plan and reusable library counts.
   * GET /admin/topics/:topicId/media-auto/plan
   */
  getPlan: async (
    token: string,
    topicId: string,
    query: { page?: number; limit?: number } = {},
  ): Promise<AutoMediaPlanResponse> => {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });

    const res = await request<AutoMediaPlanResponse>(
      `/admin/topics/${safeId(topicId)}/media-auto/plan?${params}`,
      isAutoMediaPlanResponse,
      {},
      token,
    );
    return res.data;
  },

  /**
   * Start a new auto media enrichment run with selected modes and options.
   * POST /admin/topics/:topicId/media-auto/runs
   */
  startRun: async (
    token: string,
    topicId: string,
    input: StartAutoMediaRunInput,
    idempotencyKey?: string,
  ): Promise<AutoMediaRunSummary> => {
    const key = idempotencyKey || generateUuid();

    const res = await request<AutoMediaRunSummary>(
      `/admin/topics/${safeId(topicId)}/media-auto/runs`,
      isAutoMediaRunSummary,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': key,
        },
        body: JSON.stringify(input),
      },
      token,
    );
    return res.data;
  },

  /**
   * Get run summary, status and live execution counters.
   * GET /admin/media-auto/runs/:runId
   */
  getRun: async (token: string, runId: string): Promise<AutoMediaRunSummary> => {
    const res = await request<AutoMediaRunSummary>(
      `/admin/media-auto/runs/${safeId(runId)}`,
      isAutoMediaRunSummary,
      {},
      token,
    );
    return res.data;
  },

  /**
   * Get server-side paginated items and candidates for a run.
   * GET /admin/media-auto/runs/:runId/items
   */
  getRunItems: async (
    token: string,
    runId: string,
    query: { page?: number; limit?: number; status?: string; type?: string } = {},
  ): Promise<AutoMediaRunItemsResponse> => {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (query.status) params.set('status', query.status);
    if (query.type) params.set('type', query.type);

    const res = await request<AutoMediaItem[]>(
      `/admin/media-auto/runs/${safeId(runId)}/items?${params}`,
      arrayOf(isAutoMediaItem),
      {},
      token,
    );

    const meta = res.meta || { page, limit, total: res.data.length, totalPages: 1 };
    return { data: res.data, meta };
  },

  /**
   * Explicitly process next batch of pending items (up to 5 items per call).
   * POST /admin/media-auto/runs/:runId/process
   */
  processRun: async (
    token: string,
    runId: string,
  ): Promise<{ processed: number; remainingPending: number; run: AutoMediaRunSummary }> => {
    const res = await request<{
      processed: number;
      remainingPending: number;
      run: AutoMediaRunSummary;
    }>(
      `/admin/media-auto/runs/${safeId(runId)}/process`,
      (v): v is { processed: number; remainingPending: number; run: AutoMediaRunSummary } =>
        typeof v === 'object' && v !== null && 'processed' in v && 'run' in v,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
      token,
    );
    return res.data;
  },

  /**
   * Explicitly retry a failed item.
   * POST /admin/media-auto/runs/:runId/items/:itemId/retry
   */
  retryItem: async (
    token: string,
    runId: string,
    itemId: string,
  ): Promise<AutoMediaItem> => {
    const res = await request<AutoMediaItem>(
      `/admin/media-auto/runs/${safeId(runId)}/items/${safeId(itemId)}/retry`,
      isAutoMediaItem,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
      token,
    );
    return res.data;
  },

  /**
   * Explicitly attach an approved candidate asset to the item's target (Sense or Entry).
   * POST /admin/media-auto/runs/:runId/items/:itemId/attach
   */
  attachItem: async (
    token: string,
    runId: string,
    itemId: string,
    input: AttachAutoMediaItemInput,
    idempotencyKey?: string,
  ): Promise<{ success: boolean; item: AutoMediaItem; message?: string }> => {
    const key = idempotencyKey || generateUuid();

    const res = await request<{ success: boolean; item: AutoMediaItem; message?: string }>(
      `/admin/media-auto/runs/${safeId(runId)}/items/${safeId(itemId)}/attach`,
      (v): v is { success: boolean; item: AutoMediaItem } =>
        typeof v === 'object' && v !== null && 'item' in v,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': key,
        },
        body: JSON.stringify(input),
      },
      token,
    );
    return res.data;
  },
};

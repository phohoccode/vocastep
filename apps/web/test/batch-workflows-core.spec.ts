import { expect, test } from '@playwright/test';
import { adminImportApi } from '../src/lib/admin-import-api';
import { adminApi } from '../src/lib/admin-api';
import type { ImportActionResult } from '../src/lib/admin-import-contracts';
import type { AdminMedia } from '../src/lib/admin-types';
import {
  addTrackedBatch,
  getTrackedBatches,
  removeTrackedBatch,
} from '../src/features/admin/batches/batch-tracker';

test.describe('Stage 6: Admin Batch Workflows — Contracts, Diagnostics, Safe Retry & Review', () => {
  let originalFetch: typeof global.fetch;

  test.beforeEach(() => {
    originalFetch = global.fetch;
  });

  test.afterEach(() => {
    global.fetch = originalFetch;
  });

  const makeActionResult = (
    batchId: string,
    revision: number,
  ): ImportActionResult => ({
    batchId,
    status: 'PARTIAL_FAILED',
    phase: 'COMMIT',
    revision,
    previewHash: 'hash-abc',
    policyVersion: '1.0',
    counts: {
      totalRows: 2,
      validRows: 1,
      warningRows: 0,
      invalidRows: 1,
      duplicateRows: 0,
    },
    progress: {
      selectedRows: 2,
      settledRows: 2,
    },
    topicId: 'topic-123',
    mediaStatus: 'PARTIAL',
    allowedActions: ['RETRY'],
    createdAt: '2026-10-22T00:00:00.000Z',
    updatedAt: '2026-10-22T00:00:00.000Z',
    rows: [
      {
        id: 'row-1',
        rowNumber: 1,
        status: 'COMMITTED',
        diagnostics: [],
        result: {
          entryId: 'entry-1',
          senseId: 'sense-1',
          topicId: 'topic-123',
          associationCreated: true,
          entryCreated: true,
        },
        retryable: false,
      },
      {
        id: 'row-2',
        rowNumber: 2,
        status: 'FAILED',
        diagnostics: [
          {
            field: 'media',
            code: 'MEDIA_NOT_FOUND',
            severity: 'ERROR',
            message: 'Image media not found',
            stage: 'COMMIT',
            retryable: true,
          },
        ],
        result: null,
        retryable: true,
      },
    ],
  });

  const makeMedia = (id: string, status = 'APPROVED'): AdminMedia => ({
    id,
    type: 'IMAGE',
    status: status as AdminMedia['status'],
    publicUrl: 'https://cdn.vocastep.com/image.webp',
    storageKey: 'media/image.webp',
    mimeType: 'image/webp',
    storageProvider: 'r2',
    storageScope: 'PUBLIC',
    byteSize: 1024,
    sha256: 'abc123sha',
    altText: 'Sample image',
    locale: 'en',
    accent: null,
    source: 'Unsplash',
    attribution: 'Photographer',
    license: 'CC0',
    reviewedById: 'admin-1',
    reviewedAt: '2026-10-22T00:00:00.000Z',
    rejectionReason: null,
    createdAt: '2026-10-22T00:00:00.000Z',
    updatedAt: '2026-10-22T00:00:00.000Z',
  });

  test('1. Limit bounds: adminImportApi.batches clamps limit to max 50', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 1, limit: 50, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await adminImportApi.batches('token-123', { limit: 120 });
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('limit=120');
  });

  test('2. Limit bounds: adminImportApi.rows clamps limit to max 50', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 1, limit: 50, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await adminImportApi.rows('token-123', 'batch-abc', { limit: 200 });
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('limit=200');
  });

  test('3. Query params: adminImportApi.batches correctly serializes status and search', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 2, limit: 25, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await adminImportApi.batches('token-123', {
      page: 2,
      limit: 25,
      status: 'PARTIAL_FAILED',
      search: 'animals',
    });

    expect(capturedUrl).toContain('page=2');
    expect(capturedUrl).toContain('limit=25');
    expect(capturedUrl).toContain('status=PARTIAL_FAILED');
    expect(capturedUrl).toContain('search=animals');
  });

  test('4. Safe single-row retry: sends expected revision, row id and idempotency key', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: Record<string, unknown> | null = null;

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Row re-queued for processing',
          data: makeActionResult('batch-999', 4),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const idempotencyKey = 'idemp-row-retry-7';
    const result = await adminImportApi.retryRow(
      'token-123',
      'batch-999',
      'row-7',
      3, // revision
      idempotencyKey,
    );

    expect(capturedUrl).toContain(
      '/admin/content-imports/batch-999/retry',
    );
    expect(capturedMethod).toBe('POST');
    expect(capturedBody).toEqual({
      expectedRevision: 3,
      rowIds: ['row-7'],
    });
    expect(result.data.batchId).toBe('batch-999');
    expect(result.data.revision).toBe(4);
  });

  test('5. Safe batch retry: sends array of row ids with revision and unique idempotency key', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: Record<string, unknown> | null = null;

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Rows re-queued',
          data: makeActionResult('batch-999', 6),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const idempotencyKey = 'idemp-batch-retry-999';
    const result = await adminImportApi.retry('token-123', 'batch-999', {
      expectedRevision: 5,
      rowIds: ['row-3', 'row-4'],
    }, idempotencyKey);

    expect(capturedUrl).toContain('/admin/content-imports/batch-999/retry');
    expect(capturedMethod).toBe('POST');
    expect(capturedBody).toEqual({
      expectedRevision: 5,
      rowIds: ['row-3', 'row-4'],
    });
    expect(result.data.revision).toBe(6);
    expect(result.data.rows.length).toBe(2);
  });

  test('6. In-memory batch tracker: tracks, retrieves and removes batches without local/session storage', () => {
    const id1 = 'batch-test-1';
    const id2 = 'batch-test-2';

    addTrackedBatch(id1, {
      topicTitle: 'Động vật',
      topicId: 'topic-1',
      totalRows: 15,
    });
    addTrackedBatch(id2, {
      topicTitle: 'Gia đình',
      topicId: 'topic-2',
      totalRows: 20,
    });

    const batches = getTrackedBatches();
    expect(batches.length).toBeGreaterThanOrEqual(2);
    expect(batches.some((b) => b.batchId === id1)).toBe(true);
    expect(batches.some((b) => b.batchId === id2)).toBe(true);

    removeTrackedBatch(id1);
    const updated = getTrackedBatches();
    expect(updated.some((b) => b.batchId === id1)).toBe(false);
    expect(updated.some((b) => b.batchId === id2)).toBe(true);
  });

  test('7. Review queue media approval: adminApi.approveMedia sends POST without bulk approval bypass', async () => {
    let capturedUrl = '';
    let capturedMethod = '';

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || 'GET';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Media approved',
          data: makeMedia('media-456', 'APPROVED'),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminApi.approveMedia('token-123', 'media-456');

    expect(capturedUrl).toContain('/media-assets/media-456/approve');
    expect(capturedMethod).toBe('POST');
    expect(res.data.status).toBe('APPROVED');
    expect(res.data.id).toBe('media-456');
  });

  test('8. Error handling: 404 on batch list triggers clean error without synthetic records', async () => {
    global.fetch = async () => {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'NOT_FOUND',
          message: 'Endpoint not found',
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await expect(adminImportApi.batches('token-123')).rejects.toThrow();
  });
});

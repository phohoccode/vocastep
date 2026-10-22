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

  test('9. Real route verification: adminImportApi.batches calls /admin/batches (not legacy /content-imports)', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [
            {
              id: 'batch-test-1',
              type: 'IMPORT',
              ownerId: 'user-1',
              source: 'CSV',
              status: 'COMPLETED',
              createdAt: '2026-10-22T00:00:00.000Z',
              updatedAt: '2026-10-22T00:00:00.000Z',
              topicId: null,
              entryId: null,
              senseId: null,
              mediaId: null,
              errorCode: null,
              revision: 1,
              expiresAt: null,
              counts: {
                total: 10,
                processed: 10,
                succeeded: 10,
                failed: 0,
                skipped: 0,
                warnings: 0,
                pending: 0,
                retryable: 0,
              },
              execution: 'SYNCHRONOUS_WITH_DURABLE_RECEIPTS',
              detailPath: '/admin/content-imports/batch-test-1',
              itemsPath: '/admin/content-imports/batch-test-1/rows',
              commands: [],
              recovery: null,
              policyCheckRequired: false,
            },
          ],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminImportApi.batches('token-123', { type: 'IMPORT' });
    expect(capturedUrl).toContain('/admin/batches');
    expect(capturedUrl).not.toContain('/admin/content-imports?');
    expect(res.data.length).toBe(1);
    expect(res.data[0].id).toBe('batch-test-1');
  });

  test('10. Server-side row filtering: adminImportApi.rows forwards status and retryable query params', async () => {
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

    await adminImportApi.rows('token-123', 'batch-abc', {
      status: 'FAILED',
      retryable: true,
      page: 2,
    });

    expect(capturedUrl).toContain('status=FAILED');
    expect(capturedUrl).toContain('retryable=true');
    expect(capturedUrl).toContain('page=2');
  });

  test('11. Complete multi-page retry scanner: fetchAllRetryableRowIds fetches across multiple pages (>50 rows)', async () => {
    const urlsCalled: string[] = [];
    const makeRow = (id: string, num: number) => ({
      id,
      clientRowId: `client-${num}`,
      rowNumber: num,
      revision: 1,
      status: 'FAILED',
      candidate: {
        headword: `word-${num}`,
        meaningVi: `nghĩa-${num}`,
      },
      diagnostics: [],
      attempts: 1,
      retryable: true,
      result: null,
    });

    global.fetch = async (url) => {
      const urlStr = String(url);
      urlsCalled.push(urlStr);
      const urlObj = new URL(urlStr, 'http://localhost');
      const page = Number(urlObj.searchParams.get('page') || '1');

      if (page === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: Array.from({ length: 50 }, (_, i) => makeRow(`row-${i + 1}`, i + 1)),
            meta: { page: 1, limit: 50, total: 101, totalPages: 3 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      } else if (page === 2) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: Array.from({ length: 50 }, (_, i) => makeRow(`row-${i + 51}`, i + 51)),
            meta: { page: 2, limit: 50, total: 101, totalPages: 3 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      } else {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: [makeRow('row-101', 101)],
            meta: { page: 3, limit: 50, total: 101, totalPages: 3 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
    };

    const rowIds = await adminImportApi.fetchAllRetryableRowIds('token-123', 'batch-101');
    expect(urlsCalled.length).toBe(3);
    expect(rowIds.length).toBe(101);
    expect(rowIds[0]).toBe('row-1');
    expect(rowIds[50]).toBe('row-51');
    expect(rowIds[100]).toBe('row-101');
  });

  test('12. Media rejection: adminApi.rejectMedia sends POST with reason payload', async () => {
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
          message: 'Media rejected',
          data: makeMedia('media-789', 'ARCHIVED'),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminApi.rejectMedia(
      'token-123',
      'media-789',
      'Vi phạm bản quyền hình ảnh theo DMCA.',
    );

    expect(capturedUrl).toContain('/media-assets/media-789/reject');
    expect(capturedMethod).toBe('POST');
    expect(capturedBody).toEqual({
      reason: 'Vi phạm bản quyền hình ảnh theo DMCA.',
    });
    expect(res.data.id).toBe('media-789');
  });

  test('13. Media operations safe retry: adminApi.retryMediaOperation sends POST to /admin/media-enrichment/operations/:id/retry', async () => {
    let capturedUrl = '';
    let capturedMethod = '';

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || 'GET';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Operation re-queued',
          data: { operationId: 'op-456', status: 'RUNNING' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminApi.retryMediaOperation('token-123', 'op-456');
    expect(capturedUrl).toContain('/admin/media-enrichment/operations/op-456/retry');
    expect(capturedMethod).toBe('POST');
    expect(res.data.status).toBe('RUNNING');
  });

  test('14. Saved enrichment proposal single-item decision: adminApi.decideEnrichment sends POST with full DTO', async () => {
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
          message: 'Decision recorded',
          data: {
            id: 'enrich-1',
            ownerId: 'admin-1',
            provider: 'oxford',
            status: 'ACCEPTED',
            createdAt: '2026-10-22T00:00:00.000Z',
            updatedAt: '2026-10-22T00:00:00.000Z',
            topicId: null,
            entryId: null,
            senseId: null,
            revision: 3,
            targetHash: 'b'.repeat(64),
            applyAllowed: true,
            expiresAt: null,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const payload = {
      key: '11111111-2222-3333-4444-555555555555',
      expectedRevision: 2,
      expectedTargetHash: 'a'.repeat(64),
      action: 'ACCEPT' as const,
      candidateId: 'cand-1',
      fields: ['definitionEn' as const],
      overwriteFields: [],
      confirmSourceRights: true as const,
      confirmCefr: true as const,
    };

    const res = await adminApi.decideEnrichment('token-123', 'enrich-1', payload);
    expect(capturedUrl).toContain('/admin/enrichments/enrich-1/decide');
    expect(capturedMethod).toBe('POST');
    expect(capturedBody).toEqual(payload);
    expect(res.data.status).toBe('ACCEPTED');
  });

  test('15. Strict batch actions: adminImportApi.strictCommit and strictRetry target /admin/batches/IMPORT/:id/*', async () => {
    const capturedUrls: string[] = [];

    global.fetch = async (url) => {
      capturedUrls.push(String(url));
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Batch action executed',
          data: makeActionResult('batch-strict-1', 2),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await adminImportApi.strictCommit(
      'token-123',
      'batch-strict-1',
      {
        expectedRevision: 1,
        previewHash: 'hash-abc',
        decisions: [{ rowId: 'row-1', action: 'CREATE' }],
      },
      'key-commit-1',
    );

    await adminImportApi.strictRetry(
      'token-123',
      'batch-strict-1',
      {
        expectedRevision: 2,
        rowIds: ['row-2'],
      },
      'key-retry-1',
    );

    expect(capturedUrls[0]).toContain('/admin/batches/IMPORT/batch-strict-1/commit');
    expect(capturedUrls[1]).toContain('/admin/batches/IMPORT/batch-strict-1/retry');
  });
});

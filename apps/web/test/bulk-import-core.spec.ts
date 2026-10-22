import { expect, test } from '@playwright/test';
import {
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_JSON_TEMPLATE,
} from '../src/features/admin/bulk-import/mock-data';
import {
  isImportDiagnostic,
  isImportSummary,
  isImportPreviewRow,
  isImportPreviewResult,
  isImportBatchCreatedResult,
  isImportBatchView,
  isImportActionResult,
  isImportPersistedRow,
  type ImportPreviewResult,
  type ImportBatchCreatedResult,
  type ImportBatchView,
  type ImportActionResult,
  type ImportPersistedRow,
} from '../src/lib/admin-import-contracts';
import { translateAdminError } from '../src/features/admin/admin-errors';
import { ApiClientError } from '../src/lib/api-client';

test.describe('Bulk Import Core — Contracts, Validation & Templates', () => {
  test('sample CSV template contains required fields and adheres to 9-column limit', () => {
    const lines = SAMPLE_CSV_TEMPLATE.trim().split('\n');
    expect(lines.length).toBeGreaterThan(5);

    const headers = lines[0].split(',').map((h) => h.trim());
    expect(headers).toContain('headword');
    expect(headers).toContain('meaningVi');
    expect(headers).toContain('cefrLevel');

    // System limit: at most 9 allowlisted columns
    expect(headers.length).toBeLessThanOrEqual(9);

    const allowlisted = [
      'headword',
      'meaningVi',
      'cefrLevel',
      'ipa',
      'partOfSpeech',
      'definitionEn',
      'exampleSentence',
      'exampleTranslationVi',
      'clientRowId',
    ];
    for (const h of headers) {
      expect(allowlisted).toContain(h);
    }
  });

  test('sample JSON template parses into valid array of candidate records', () => {
    const data = JSON.parse(SAMPLE_JSON_TEMPLATE);
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThanOrEqual(3);

    for (const row of data) {
      expect(typeof row.headword).toBe('string');
      expect(typeof row.meaningVi).toBe('string');
      expect(['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(
        row.cefrLevel,
      );
    }
  });

  test('isImportDiagnostic validates ERROR and WARNING diagnostics', () => {
    const validDiag = {
      field: 'cefrLevel',
      code: 'CEFR_MISMATCH',
      message: 'Sense and topic levels must match.',
      severity: 'ERROR',
      stage: 'VALIDATE',
      retryable: false,
    };
    expect(isImportDiagnostic(validDiag)).toBe(true);

    const warningDiag = {
      field: 'media',
      code: 'MEDIA_MISSING',
      message: 'Text import does not create images or audio.',
      severity: 'WARNING',
      stage: 'VALIDATE',
      retryable: false,
    };
    expect(isImportDiagnostic(warningDiag)).toBe(true);

    // Invalid severity
    expect(isImportDiagnostic({ ...validDiag, severity: 'INFO' })).toBe(false);
    // Missing retryable
    expect(isImportDiagnostic({ ...validDiag, retryable: undefined })).toBe(
      false,
    );
  });

  test('isImportSummary validates total, valid, warnings, invalid, and duplicates counts', () => {
    const summary = {
      total: 10,
      valid: 7,
      warnings: 3,
      invalid: 3,
      duplicates: 2,
    };
    expect(isImportSummary(summary)).toBe(true);
    expect(isImportSummary({ total: 10 })).toBe(false);
  });

  test('isImportPreviewRow and isImportPersistedRow validate row shapes', () => {
    const previewRow = {
      clientRowId: 'row_1',
      rowNumber: 1,
      candidate: { headword: 'apple', meaningVi: 'quả táo', cefrLevel: 'A1' },
      diagnostics: [],
      status: 'READY' as const,
    };
    expect(isImportPreviewRow(previewRow)).toBe(true);
    expect(isImportPreviewRow({ ...previewRow, status: 'UNKNOWN' })).toBe(
      false,
    );

    const persistedRow: ImportPersistedRow = {
      id: 'row-1',
      clientRowId: 'row_1',
      rowNumber: 1,
      revision: 1,
      status: 'COMMITTED_DRAFT',
      candidate: { headword: 'apple', meaningVi: 'quả táo', cefrLevel: 'A1' },
      diagnostics: [],
      attempts: 0,
      retryable: false,
    };
    expect(isImportPersistedRow(persistedRow)).toBe(true);
    expect(isImportPersistedRow({ ...persistedRow, id: undefined })).toBe(
      false,
    );
  });

  test('isImportPreviewResult validates full preview payload', () => {
    const preview: ImportPreviewResult = {
      inputHash: 'a'.repeat(64),
      previewHash: 'b'.repeat(64),
      policyVersion: 'text-import-v1',
      summary: {
        total: 2,
        valid: 1,
        warnings: 1,
        invalid: 1,
        duplicates: 0,
      },
      rows: [
        {
          clientRowId: 'row_1',
          rowNumber: 1,
          candidate: {
            headword: 'apple',
            meaningVi: 'quả táo',
            cefrLevel: 'A1',
          },
          diagnostics: [
            {
              field: 'media',
              code: 'MEDIA_MISSING',
              message: 'Media warning',
              severity: 'WARNING',
              stage: 'VALIDATE',
              retryable: false,
            },
          ],
          status: 'READY',
        },
        {
          clientRowId: 'row_2',
          rowNumber: 2,
          candidate: {
            headword: 'pear',
            meaningVi: 'quả lê',
            cefrLevel: 'A3',
          },
          diagnostics: [
            {
              field: 'cefrLevel',
              code: 'INVALID_CEFR',
              message: 'Invalid level',
              severity: 'ERROR',
              stage: 'VALIDATE',
              retryable: false,
            },
          ],
          status: 'INVALID',
        },
      ],
      truncated: false,
      status: 'NEEDS_REVIEW',
    };

    expect(isImportPreviewResult(preview)).toBe(true);

    // Missing summary makes it false
    expect(isImportPreviewResult({ ...preview, summary: undefined })).toBe(
      false,
    );
  });

  test('isImportBatchCreatedResult validates 201 created response', () => {
    const created: ImportBatchCreatedResult = {
      batchId: 'batch-1234',
      revision: 1,
      statusUrl: '/api/v1/admin/content-imports/batch-1234',
      inputHash: 'a'.repeat(64),
      previewHash: 'b'.repeat(64),
      policyVersion: 'text-import-v1',
      summary: { total: 1, valid: 1, warnings: 0, invalid: 0, duplicates: 0 },
      rows: [
        {
          id: 'server-row-1',
          clientRowId: 'row_1',
          rowNumber: 1,
          candidate: {
            headword: 'apple',
            meaningVi: 'quả táo',
            cefrLevel: 'A1',
          },
          diagnostics: [],
          status: 'READY',
        },
      ],
      truncated: false,
      status: 'PREVIEW_READY',
    };

    expect(isImportBatchCreatedResult(created)).toBe(true);
    expect(isImportBatchCreatedResult({ ...created, batchId: undefined })).toBe(
      false,
    );
  });

  test('isImportBatchView validates batch status and counts', () => {
    const view: ImportBatchView = {
      batchId: 'batch-1234',
      status: 'SUCCEEDED',
      phase: 'COMMIT',
      revision: 2,
      previewHash: 'b'.repeat(64),
      policyVersion: 'text-import-v1',
      counts: {
        totalRows: 5,
        COMMITTED_DRAFT: 4,
        REUSED: 1,
        SKIPPED: 0,
        FAILED: 0,
      },
      progress: {
        selectedRows: 5,
        settledRows: 5,
      },
      topicId: 'topic-1',
      mediaStatus: 'NOT_REQUESTED',
      allowedActions: [],
      createdAt: '2026-10-20T00:00:00.000Z',
      updatedAt: '2026-10-20T00:01:00.000Z',
    };

    expect(isImportBatchView(view)).toBe(true);
  });

  test('isImportActionResult validates execution response with row outcomes', () => {
    const actionResult: ImportActionResult = {
      batchId: 'batch-1234',
      status: 'PARTIAL_FAILED',
      phase: 'COMMIT',
      revision: 2,
      previewHash: 'b'.repeat(64),
      policyVersion: 'text-import-v1',
      counts: {
        totalRows: 2,
        COMMITTED_DRAFT: 1,
        FAILED: 1,
      },
      progress: {
        selectedRows: 2,
        settledRows: 2,
      },
      topicId: 'topic-1',
      mediaStatus: 'NOT_REQUESTED',
      allowedActions: ['RETRY'],
      createdAt: '2026-10-20T00:00:00.000Z',
      updatedAt: '2026-10-20T00:01:00.000Z',
      rows: [
        {
          id: 'row-1',
          rowNumber: 1,
          status: 'COMMITTED_DRAFT',
          diagnostics: [],
          result: {
            entryId: 'entry-1',
            senseId: 'sense-1',
            topicId: 'topic-1',
            entryCreated: true,
          },
        },
        {
          id: 'row-2',
          rowNumber: 2,
          status: 'FAILED',
          diagnostics: [
            {
              field: 'row',
              code: 'DATABASE_UNAVAILABLE',
              message: 'Temporary database failure; retry this row.',
              severity: 'ERROR',
              stage: 'COMMIT',
              retryable: true,
            },
          ],
          retryable: true,
        },
      ],
    };

    expect(isImportActionResult(actionResult)).toBe(true);
  });

  test('translateAdminError translates validation, conflict and payload errors safely', () => {
    // 400 validation error
    const err400 = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Validation failed',
      [
        {
          field: 'input.csv',
          codes: ['COLUMN_LIMIT'],
          messages: ['At most nine CSV columns are supported.'],
        },
      ],
    );
    const res400 = translateAdminError(err400);
    expect(res400.title).toBe('Thông tin chưa hợp lệ');
    expect(res400.fieldErrors['input.csv']).toContain('nine CSV columns');

    // 409 conflict error
    const err409 = new ApiClientError(
      409,
      'TOPIC_SLUG_EXISTS',
      'Choose an unused topic slug.',
    );
    const res409 = translateAdminError(err409);
    expect(res409.title).toBe('Xung đột trạng thái nội dung');

    // 413 payload too large
    const err413 = new ApiClientError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Payload too large',
    );
    const res413 = translateAdminError(err413);
    expect(res413.title).toBeTruthy();
  });

  test('sample topics test fixture has standard CEFR levels and valid slugs', () => {
    const SAMPLE_TOPICS = [
      {
        id: 'topic-1',
        title: 'Động vật quen thuộc (Mới)',
        slug: 'dong-vat-quen-thuoc',
        cefrLevel: 'A1',
        description: 'Bộ từ vựng cơ bản về các con vật quen thuộc trong đời sống thường ngày.',
      },
      {
        id: 'topic-2',
        title: 'Everyday Objects',
        slug: 'everyday-objects',
        cefrLevel: 'A1',
        description: 'Learn five familiar objects.',
      },
      {
        id: 'topic-3',
        title: 'Ẩm thực & Bữa ăn',
        slug: 'am-thuc-bua-an',
        cefrLevel: 'A2',
        description: 'Từ vựng các món ăn, đồ uống và thói quen ăn uống hằng ngày.',
      },
    ];

    expect(SAMPLE_TOPICS.length).toBeGreaterThanOrEqual(3);
    for (const t of SAMPLE_TOPICS) {
      expect(['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(
        t.cefrLevel,
      );
      expect(t.slug).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

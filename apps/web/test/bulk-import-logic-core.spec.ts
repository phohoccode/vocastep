import { expect, test } from '@playwright/test';
import {
  buildImportDecisions,
  buildImportPreviewPayload,
  filterImportRows,
  formatBytes,
  getImportDecisionStats,
  initializeImportDecisions,
  paginateImportRows,
  toImportActionRows,
  type ImportSourceConfig,
  type RowDecisions,
} from '../src/features/admin/bulk-import/import-logic';
import { loadAllImportRows } from '../src/features/admin/bulk-import/import-rows';
import type { ImportPersistedRow } from '../src/lib/admin-import-contracts';
import { ApiClientError } from '../src/lib/api-client';

const config: ImportSourceConfig = {
  format: 'CSV',
  targetType: 'NEW_TOPIC',
  sourceText: '',
  selectedTopicId: '',
  newTopicTitle: ' Topic ',
  newTopicSlug: ' topic ',
  newTopicDesc: ' Description ',
  newTopicLevel: 'B1',
  provider: ' ',
  attribution: '',
};
const row = (index: number): ImportPersistedRow => ({
  id: `row-${index}`,
  clientRowId: `client-${index}`,
  rowNumber: index,
  revision: 1,
  status: 'READY',
  candidate: {
    headword: `word-${index}`,
    meaningVi: `meaning-${index}`,
    cefrLevel: 'B1',
  },
  diagnostics: [],
  attempts: 0,
  retryable: false,
});

test('CSV stays byte-for-byte intact, including BOM, quoted commas and invalid syntax for server validation', () => {
  for (const sourceText of [
    '',
    '\ufeffheadword,meaningVi,cefrLevel\r\n"word, one",nghĩa,B1',
    '"unclosed',
    'unknown,column',
  ]) {
    const payload = buildImportPreviewPayload({ ...config, sourceText });
    expect(payload.input).toStrictEqual({ format: 'CSV', csv: sourceText });
    expect(payload.target).toStrictEqual({
      newTopic: {
        title: 'Topic',
        slug: 'topic',
        description: 'Description',
        cefrLevel: 'B1',
      },
    });
    expect(payload.sourceDeclaration).toStrictEqual({
      kind: 'SELF_AUTHORED',
      provider: 'VocaStep Editorial Team',
      attribution: undefined,
    });
    expect(payload.duplicatePolicy).toBe('REVIEW');
    expect(JSON.stringify(payload)).not.toContain('attribution');
  }
});

test('JSON arrays and wrapped rows preserve record values/order without adding client-side row validation', () => {
  const rows = [
    { headword: ' second ', meaningVi: null },
    { headword: 'first', optional: '' },
  ];
  for (const sourceText of [JSON.stringify(rows), JSON.stringify({ rows })]) {
    const payload = buildImportPreviewPayload({
      ...config,
      format: 'JSON',
      sourceText,
      targetType: 'EXISTING_TOPIC',
      selectedTopicId: ' topic-key ',
      provider: ' Provider ',
      attribution: ' Attribution ',
    });
    expect(payload.input).toStrictEqual({ format: 'JSON', rows });
    expect(payload.target).toStrictEqual({ topicId: ' topic-key ' });
    expect(payload.sourceDeclaration).toStrictEqual({
      kind: 'SELF_AUTHORED',
      provider: 'Provider',
      attribution: 'Attribution',
    });
  }
  // These are deliberately left to the existing backend DTO/parser, as before.
  expect(
    buildImportPreviewPayload({
      ...config,
      format: 'JSON',
      sourceText: '[null,42,"text"]',
    }).input.rows,
  ).toStrictEqual([null, 42, 'text']);
});

test('invalid JSON and invalid top-level shapes retain the original error contract', () => {
  for (const sourceText of [
    '',
    '{',
    '{}',
    'null',
    '"text"',
    '42',
    '{"rows":{}}',
  ]) {
    let error: unknown;
    try {
      buildImportPreviewPayload({ ...config, format: 'JSON', sourceText });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 400, code: 'INVALID_JSON' });
  }
  expect(() =>
    buildImportPreviewPayload({ ...config, format: 'JSON', sourceText: '{}' }),
  ).toThrow('JSON phải là một mảng các đối tượng từ vựng.');
  expect(() =>
    buildImportPreviewPayload({
      ...config,
      format: 'JSON',
      sourceText: JSON.stringify(Array.from({ length: 1001 }, () => ({}))),
    }),
  ).toThrow('Số lượng dòng (1001) vượt quá giới hạn tối đa 1000 dòng dữ liệu.');
});

for (const count of [0, 1, 50, 51, 100, 101, 151, 1000]) {
  test(`all ${count} rows retain identity, decisions and order across pages`, () => {
    const rows = Array.from({ length: count }, (_, i) => row(i + 1));
    const decisions = initializeImportDecisions({}, rows);
    expect(Object.keys(decisions)).toHaveLength(count);
    const paged = Array.from(
      { length: Math.max(1, Math.ceil(count / 50)) },
      (_, i) => paginateImportRows(rows, i + 1),
    ).flat();
    expect(paged).toStrictEqual(rows);
    expect(
      buildImportDecisions(rows, decisions).map((decision) => decision.rowId),
    ).toStrictEqual(rows.map((value) => value.id));
    expect(getImportDecisionStats(rows, decisions)).toStrictEqual({
      create: count,
      reuse: 0,
      skip: 0,
      invalidCount: 0,
    });
    expect(
      buildImportPreviewPayload({
        ...config,
        format: 'JSON',
        sourceText: JSON.stringify(rows.map((value) => value.candidate)),
      }).input.rows,
    ).toHaveLength(count);
  });
}

test('staging preserves previous decisions by rowNumber and invalid/reuse defaults across subsequent pages', () => {
  const previous: RowDecisions = { 51: { action: 'SKIP', reason: '' } };
  const invalid = { ...row(2), status: 'INVALID' };
  const reused = {
    ...row(9),
    existing: { entryId: 'entry', senseIds: ['sense-first', 'sense-second'] },
  };
  const decisions = initializeImportDecisions(previous, [
    row(51),
    invalid,
    reused,
  ]);
  expect(previous).toStrictEqual({ 51: { action: 'SKIP', reason: '' } });
  expect(decisions[51]).toBe(previous[51]);
  expect(decisions[2]).toStrictEqual({
    action: 'SKIP',
    reason: 'Dòng có lỗi xác thực',
  });
  expect(decisions[9]).toStrictEqual({ action: 'REUSE' });
  const mapped = buildImportDecisions([row(51), invalid, reused], decisions);
  expect(mapped[0]).toStrictEqual({
    rowId: 'row-51',
    action: 'SKIP',
    reason: 'Bỏ qua dòng này',
  });
  expect(mapped[2]).toStrictEqual({
    rowId: 'row-9',
    action: 'REUSE',
    entryId: 'entry',
    senseId: 'sense-first',
    confirmSourceRights: true,
    confirmCefr: true,
    confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
  });
  expect(
    getImportDecisionStats([invalid], { 2: { action: 'CREATE' } }),
  ).toStrictEqual({ create: 0, reuse: 0, skip: 1, invalidCount: 1 });
  expect(buildImportDecisions([{ ...row(1), id: '' }], {})).toStrictEqual([]);
});

test('status/duplicate filters preserve diagnostic rules and server row order', () => {
  const rows = [
    'DUPLICATE_IN_FILE',
    'SENSE_EXISTS',
    'ENTRY_EXISTS',
    'MEDIA_MISSING',
  ].map((code, i) => ({
    ...row(i + 1),
    diagnostics: [
      {
        field: 'row',
        code,
        message: code,
        severity: 'WARNING' as const,
        stage: 'VALIDATE' as const,
        retryable: false,
      },
    ],
  }));
  rows[1].status = 'NEEDS_REVIEW';
  rows[2].status = 'INVALID';
  expect(filterImportRows(rows, 'ALL')).toBe(rows);
  expect(
    filterImportRows(rows, 'DUPLICATE').map((value) => value.rowNumber),
  ).toEqual([1, 2, 3]);
  expect(
    filterImportRows(rows, 'READY').map((value) => value.rowNumber),
  ).toEqual([1, 4]);
  expect(
    filterImportRows(rows, 'NEEDS_REVIEW').map((value) => value.rowNumber),
  ).toEqual([2]);
  expect(
    filterImportRows(rows, 'INVALID').map((value) => value.rowNumber),
  ).toEqual([3]);
});

test('results ledger keeps failed/skipped/committed statuses, diagnostic references, and undefined fields', () => {
  const values = ['FAILED', 'SKIPPED', 'COMMITTED_DRAFT'].map((status, i) => ({
    ...row(i + 1),
    status,
  }));
  const result = toImportActionRows(values);
  expect(result[0]).toStrictEqual({
    id: 'row-1',
    rowNumber: 1,
    status: 'FAILED',
    diagnostics: [],
    result: undefined,
    retryable: false,
  });
  expect(result[0].diagnostics).toBe(values[0].diagnostics);
  expect(result.map((value) => value.status)).toEqual(
    values.map((value) => value.status),
  );
  expect([0, 1023, 1024, 1048576].map(formatBytes)).toEqual([
    '0 B',
    '1023 B',
    '1.0 KB',
    '1.00 MB',
  ]);
});

for (const count of [0, 1, 50, 51, 100, 101]) {
  test(`authenticated row loader fetches ${count} rows sequentially with the existing API client`, async () => {
    const originalFetch = globalThis.fetch;
    const rows = Array.from({ length: count }, (_, i) => row(i + 1));
    const calls: number[] = [];
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      const page = Number(url.searchParams.get('page'));
      calls.push(page);
      expect(url.pathname).toBe('/api/v1/admin/content-imports/batch-key/rows');
      expect(url.searchParams.get('limit')).toBe('50');
      expect(new Headers(init?.headers).get('Authorization')).toBe(
        'Bearer fixture-token',
      );
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Fixture',
          data: rows.slice((page - 1) * 50, page * 50),
          meta: {
            page,
            limit: 50,
            total: count,
            totalPages: Math.ceil(count / 50),
          },
        }),
        { status: 200 },
      );
    };
    try {
      expect(
        await loadAllImportRows(
          (operation) => operation('fixture-token'),
          'batch-key',
        ),
      ).toStrictEqual(rows);
      expect(calls).toEqual(
        Array.from(
          { length: Math.max(1, Math.ceil(count / 50)) },
          (_, i) => i + 1,
        ),
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
}

test('page failure propagates to the caller rather than silently returning partial staging data', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const page = new URL(String(input), 'http://localhost').searchParams.get(
      'page',
    );
    if (page === '2') throw new TypeError('Lost page response');
    return new Response(
      JSON.stringify({
        success: true,
        message: 'Fixture',
        data: [row(1)],
        meta: { page: 1, limit: 50, total: 51, totalPages: 2 },
      }),
      { status: 200 },
    );
  };
  try {
    await expect(
      loadAllImportRows((operation) => operation('fixture-token'), 'batch-key'),
    ).rejects.toBeInstanceOf(ApiClientError);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

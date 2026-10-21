import { PayloadTooLargeException } from '@nestjs/common';
import { RequestValidationException } from '../common/http/validation.exception';
import { parseCsv, parseImport, SOURCE_BYTES } from './import.parser';

const headers = 'headword,meaningVi,cefrLevel';
const row = { headword: 'apple', meaningVi: 'quả táo', cefrLevel: 'A1' };
const codes = (value: unknown) =>
  parseImport({ format: 'JSON', rows: [value] })[0].diagnostics.map(
    (item) => item.code,
  );

describe('bounded text import parser', () => {
  it('accepts UTF-8 BOM, CRLF, Vietnamese and NFC normalization', () => {
    const rows = parseImport({
      format: 'CSV',
      csv: `\uFEFF${headers}\r\napple,quả táo,A1\r\n`,
    });
    expect(rows[0]).toMatchObject({
      rowNumber: 1,
      candidate: row,
      diagnostics: [],
    });
  });
  it('preserves quoted commas, escaped quotes and multiline cell with ordinal row numbers', () => {
    const rows = parseImport({
      format: 'CSV',
      csv: `${headers},exampleSentence\n"red, apple","quả ""táo""",A1,"First\nsecond"\npear,lê,A1,Example`,
    });
    expect(rows[0].candidate).toMatchObject({
      headword: 'red, apple',
      meaningVi: 'quả "táo"',
      exampleSentence: 'First\nsecond',
    });
    expect(rows[1].rowNumber).toBe(2);
  });
  it('accepts all seven sense CEFR levels and keeps distinct senses', () => {
    const levels = ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    expect(
      parseImport({
        format: 'JSON',
        rows: levels.map((cefrLevel) => ({ ...row, cefrLevel })),
      }).every((item) => !item.diagnostics.length),
    ).toBe(true);
  });
  it.each([
    '',
    headers,
    'headword,meaningVi\na,b',
    `${headers},headword\na,b,A1,a`,
    'headword,meaningVi,bogus\na,b,c',
    `${headers}\na,b`,
    `${headers}\na,b,A1,extra`,
    `${headers}\n"unclosed,b,A1`,
    `${headers}\na"b,b,A1`,
    `${headers}\n"a"junk,b,A1`,
  ])(
    'rejects empty/malformed CSV and missing/duplicate/unknown headers: %s',
    (csv) => {
      expect(() => parseCsv(csv)).toThrow(RequestValidationException);
    },
  );
  it('rejects a cell larger than the scanner budget', () => {
    expect(() => parseCsv(`${headers}\n${'a'.repeat(2001)},b,A1`)).toThrow(
      RequestValidationException,
    );
  });
  it('enforces actual UTF-8 byte limit and row limit for both formats', () => {
    expect(() =>
      parseImport({ format: 'CSV', csv: 'á'.repeat(SOURCE_BYTES / 2 + 1) }),
    ).toThrow(PayloadTooLargeException);
    expect(() =>
      parseImport({
        format: 'JSON',
        rows: Array.from({ length: 1001 }, () => row),
      }),
    ).toThrow(PayloadTooLargeException);
    expect(() =>
      parseImport({
        format: 'CSV',
        csv:
          headers +
          '\n' +
          Array.from({ length: 1001 }, () => 'a,b,A1').join('\n'),
      }),
    ).toThrow(PayloadTooLargeException);
  });
  it('rejects ambiguous input shape and invalid decoded encoding', () => {
    expect(() =>
      parseImport({ format: 'CSV', csv: headers, rows: [] }),
    ).toThrow(RequestValidationException);
    expect(() =>
      parseImport({ format: 'JSON', csv: '[]', rows: [row] }),
    ).toThrow(RequestValidationException);
    expect(() => parseImport({ format: 'JSON' })).toThrow(
      RequestValidationException,
    );
    expect(() => parseImport({ format: 'JSON', rows: [] })).toThrow(
      RequestValidationException,
    );
    expect(() =>
      parseImport({ format: 'CSV', csv: `${headers}\na,\uFFFD,A1` }),
    ).toThrow(RequestValidationException);
  });
  it.each([null, false, 3, 'text', []])(
    'reports non-object JSON row: %s',
    (value) => expect(codes(value)).toContain('INVALID_ROW'),
  );
  it('reports unknown fields, types, missing fields, limits and invalid CEFR by field', () => {
    expect(
      codes({
        headword: ' ',
        meaningVi: 4,
        cefrLevel: 'A3',
        status: 'PUBLISHED',
      }),
    ).toEqual(
      expect.arrayContaining([
        'UNKNOWN_FIELD',
        'REQUIRED_FIELD',
        'INVALID_TYPE',
        'INVALID_CEFR',
      ]),
    );
    expect(
      codes({ ...row, ipa: 'x'.repeat(121), exampleSentence: null }),
    ).toEqual(expect.arrayContaining(['INVALID_FIELD', 'INVALID_TYPE']));
    expect(codes({ ...row, headword: 'İ'.repeat(255) })).toContain(
      'INVALID_FIELD',
    );
    expect(codes({})).toEqual([
      'REQUIRED_FIELD',
      'REQUIRED_FIELD',
      'REQUIRED_FIELD',
    ]);
  });
  it('distinguishes duplicate senses from an existing headword with a different sense/level', () => {
    const rows = parseImport({
      format: 'JSON',
      rows: [
        row,
        { ...row, headword: ' APPLE ', meaningVi: 'QUẢ TÁO' },
        { ...row, meaningVi: 'cây táo' },
        { ...row, cefrLevel: 'A2' },
      ],
    });
    expect(rows[1].diagnostics[0].code).toBe('DUPLICATE_IN_FILE');
    expect(rows[2].diagnostics).toEqual([]);
    expect(rows[3].diagnostics).toEqual([]);
  });
  it('reports duplicate/invalid clientRowIds without using them as execution identity', () => {
    const rows = parseImport({
      format: 'JSON',
      rows: [
        { ...row, clientRowId: 'row_2' },
        { ...row, meaningVi: 'cây' },
        { ...row, clientRowId: '../bad' },
      ],
    });
    expect(rows[1].diagnostics.map((item) => item.code)).toContain(
      'DUPLICATE_ROW_ID',
    );
    expect(rows[2].diagnostics.map((item) => item.code)).toContain(
      'INVALID_ROW_ID',
    );
  });
});

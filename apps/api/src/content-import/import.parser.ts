import { PayloadTooLargeException } from '@nestjs/common';
import { CefrLevel } from '../generated/prisma/enums';
import { invalid } from '../admin/content-errors';
import {
  collisionKey,
  diagnostic,
  fieldLimits,
  type Candidate,
  type ContentField,
  type ParsedRow,
} from './import.types';
import type { ImportInputDto } from './import.dto';

export const SOURCE_BYTES = 2 * 1024 * 1024;
const columns = [...Object.keys(fieldLimits), 'clientRowId'];
const required = ['headword', 'meaningVi', 'cefrLevel'];

/** Bounded RFC4180-style scanner; ordinal records are independent of physical lines. */
export function parseCsv(source: string): Record<string, unknown>[] {
  const records: string[][] = [];
  let record: string[] = [],
    cell = '',
    state: 'START' | 'PLAIN' | 'QUOTED' | 'CLOSED' = 'START';
  const pushCell = () => {
    record.push(cell);
    cell = '';
    state = 'START';
    if (record.length > 9)
      invalid(
        'input.csv',
        'COLUMN_LIMIT',
        'At most nine CSV columns are supported.',
      );
  };
  const pushRecord = () => {
    pushCell();
    records.push(record);
    record = [];
    if (records.length > 1001) throw new PayloadTooLargeException();
  };
  const csv = source.replace(/^\uFEFF/, '');
  for (let index = 0; index < csv.length; index++) {
    const char = csv[index];
    if (state === 'QUOTED') {
      if (char === '"') {
        if (csv[index + 1] === '"') {
          cell += '"';
          index++;
        } else state = 'CLOSED';
      } else cell += char;
    } else if (char === ',') pushCell();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && csv[index + 1] === '\n') index++;
      pushRecord();
    } else if (char === '"' && state === 'START') state = 'QUOTED';
    else if (char === '"' || state === 'CLOSED')
      invalid('input.csv', 'MALFORMED_CSV', 'CSV quoting is malformed.');
    else {
      cell += char;
      state = 'PLAIN';
    }
    if (cell.length > 2000)
      invalid(
        'input.csv',
        'CELL_LIMIT',
        'A CSV cell exceeds the allowed size.',
      );
  }
  if (state === 'QUOTED')
    invalid('input.csv', 'MALFORMED_CSV', 'CSV has an unclosed quoted cell.');
  if (record.length || cell.length || state !== 'START') pushRecord();
  const headers = records.shift()?.map((header) => header.trim());
  if (
    !headers ||
    new Set(headers).size !== headers.length ||
    headers.some((header) => !columns.includes(header)) ||
    required.some((key) => !headers.includes(key))
  )
    invalid(
      'input.csv',
      'INVALID_HEADERS',
      'CSV needs unique allowlisted headers including headword, meaningVi and cefrLevel.',
    );
  if (!records.length)
    invalid('input', 'EMPTY_INPUT', 'Provide at least one data row.');
  return records.map((values) => {
    if (values.length !== headers.length)
      invalid(
        'input.csv',
        'COLUMN_COUNT',
        'Every CSV record must match the header column count.',
      );
    return Object.fromEntries(
      headers.map((header, index) => [header, values[index]]),
    );
  });
}

export function parseImport(input: ImportInputDto): ParsedRow[] {
  if (
    (input.format === 'CSV' &&
      (typeof input.csv !== 'string' || input.rows !== undefined)) ||
    (input.format === 'JSON' &&
      (!Array.isArray(input.rows) || input.csv !== undefined)) ||
    !['CSV', 'JSON'].includes(input.format)
  )
    invalid(
      'input',
      'INVALID_FORMAT',
      'Provide exactly CSV text or a JSON rows array for the declared format.',
    );
  const source =
    input.format === 'CSV' ? input.csv! : JSON.stringify(input.rows);
  if (Buffer.byteLength(source, 'utf8') > SOURCE_BYTES)
    throw new PayloadTooLargeException();
  // Lone UTF-16 surrogates and decoded replacement characters cannot certify UTF-8 input.
  if (
    /\uFFFD|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
      source,
    )
  )
    invalid(
      'input',
      'INVALID_ENCODING',
      'Input must contain valid UTF-8 text.',
    );
  const rows: unknown[] =
    input.format === 'CSV' ? parseCsv(source) : input.rows!;
  if (!rows.length)
    invalid('input', 'EMPTY_INPUT', 'Provide at least one data row.');
  if (rows.length > 1000) throw new PayloadTooLargeException();
  const ids = new Set<string>(),
    identities = new Set<string>();
  return rows.map((value, index) => {
    const result: ParsedRow = {
      clientRowId: `row_${index + 1}`,
      rowNumber: index + 1,
      candidate: {},
      diagnostics: [],
    };
    const fail = (field: string, code: string, message: string) =>
      result.diagnostics.push(diagnostic(field, code, message));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      fail('row', 'INVALID_ROW', 'Each row must be an object.');
      return result;
    }
    const row = value as Record<string, unknown>;
    if (Object.keys(row).some((key) => !columns.includes(key)))
      fail('row', 'UNKNOWN_FIELD', 'Row contains unsupported fields.');
    if (row.clientRowId !== undefined && row.clientRowId !== '') {
      if (
        typeof row.clientRowId !== 'string' ||
        !/^[A-Za-z0-9_-]{1,64}$/.test(row.clientRowId)
      )
        fail(
          'clientRowId',
          'INVALID_ROW_ID',
          'Row ID must have 1–64 letters, digits, underscores or hyphens.',
        );
      else result.clientRowId = row.clientRowId;
    }
    if (ids.has(result.clientRowId))
      fail(
        'clientRowId',
        'DUPLICATE_ROW_ID',
        'Row IDs must be unique within the input.',
      );
    ids.add(result.clientRowId);
    for (const [field, limit] of Object.entries(fieldLimits)) {
      const value = row[field];
      if (value === undefined) {
        if (required.includes(field))
          fail(field, 'REQUIRED_FIELD', 'This field is required.');
        continue;
      }
      if (typeof value !== 'string') {
        fail(field, 'INVALID_TYPE', 'This field must be a string.');
        continue;
      }
      const normalized = value.trim().normalize('NFC');
      if (
        normalized.length > limit ||
        (field === 'headword' && normalized.toLowerCase().length > limit) ||
        Array.from(normalized).some(
          (char) =>
            char.charCodeAt(0) < 32 && !['\t', '\n', '\r'].includes(char),
        ) ||
        /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
          normalized,
        )
      ) {
        fail(
          field,
          'INVALID_FIELD',
          'Field is too long or contains unsupported control characters.',
        );
        continue;
      }
      if (!normalized && required.includes(field))
        fail(field, 'REQUIRED_FIELD', 'This field is required.');
      if (
        field === 'cefrLevel' &&
        !Object.values(CefrLevel).includes(normalized as CefrLevel)
      )
        fail(field, 'INVALID_CEFR', 'Choose a supported CEFR level.');
      result.candidate[field as ContentField] = normalized;
    }
    const candidate: Candidate = result.candidate;
    if (candidate.headword && candidate.meaningVi && candidate.cefrLevel) {
      const identity = JSON.stringify([
        collisionKey(candidate.headword),
        candidate.cefrLevel,
        collisionKey(candidate.meaningVi),
      ]);
      if (identities.has(identity))
        fail(
          'meaningVi',
          'DUPLICATE_IN_FILE',
          'This headword, level and meaning already appear earlier in the input.',
        );
      identities.add(identity);
    }
    return result;
  });
}

import type { ContentImportRow } from '../generated/prisma/client';
import {
  assertDecision,
  inspectRows,
  RowFailure,
  summary,
  writeRow,
} from './import.engine';
import type { ImportUnitOfWork } from './import.repository';
import type { ImportDecisionDto } from './import.dto';
import { parseImport } from './import.parser';
import { diagnostic } from './import.types';

const candidate = { headword: 'apple', meaningVi: 'quả táo', cefrLevel: 'A1' };
const frozen = (changes: Partial<ContentImportRow> = {}): ContentImportRow => ({
  id: 'row',
  batchId: 'batch',
  clientRowId: 'client',
  rowNumber: 1,
  candidate,
  diagnostics: [],
  status: 'QUEUED',
  decision: null,
  result: null,
  attempts: 0,
  retryable: false,
  updatedAt: new Date(),
  ...changes,
});
const decision: ImportDecisionDto = {
  rowId: 'row',
  action: 'CREATE',
  confirmSourceRights: true,
  confirmCefr: true,
  confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
};
const fake = () => {
  const unit = {
    topic: jest.fn().mockResolvedValue({
      id: 'topic',
      status: 'DRAFT',
      cefrLevel: 'A1',
      vocabulary: [],
    }),
    entryByHeadword: jest.fn().mockResolvedValue(null),
    entriesByHeadwords: jest.fn().mockResolvedValue(new Map()),
    senseByIdentity: jest.fn().mockResolvedValue(null),
    createEntry: jest.fn().mockResolvedValue({
      id: 'entry',
      normalizedHeadword: 'apple',
      status: 'DRAFT',
      ipa: null,
    }),
    createSense: jest.fn().mockResolvedValue({ id: 'sense' }),
    addAssociation: jest.fn(),
    updateRow: jest.fn(),
    audit: jest.fn(),
  };
  // The fake is intentionally a subset: tests fail if a new persistence operation is used.
  return { unit, port: unit as unknown as ImportUnitOfWork };
};
describe('text import row business rules', () => {
  it('07C: keeps101 preview rows ordered with one deduplicated lookup and existing sense diagnostics', async () => {
    const { unit, port } = fake();
    const existing = {
      id: 'existing',
      normalizedHeadword: 'term 0',
      status: 'DRAFT',
      ipa: null,
      senses: [{ id: 'sense', meaningVi: 'meaning 0', cefrLevel: 'A1' }],
    };
    unit.entriesByHeadwords.mockResolvedValue(new Map([['term 0', existing]]));
    unit.entryByHeadword.mockImplementation((headword: string) =>
      Promise.resolve(headword === 'term 0' ? existing : null),
    );
    const rows = await inspectRows(
      port,
      parseImport({
        format: 'JSON',
        rows: Array.from({ length: 101 }, (_, i) => ({
          headword: i === 100 ? ' TERM 0 ' : `term ${i}`,
          meaningVi: `meaning ${i}`,
          cefrLevel: 'A1',
        })),
      }),
      'A1',
    );
    expect(rows.map((row) => row.rowNumber)).toEqual(
      Array.from({ length: 101 }, (_, i) => i + 1),
    );
    expect(rows[0].existing?.senseIds).toEqual(['sense']);
    expect(rows[100].existing?.senseIds).toEqual([]);
    expect(rows[50].status).toBe('READY');
    expect(unit.entriesByHeadwords).toHaveBeenCalledTimes(1);
    expect(unit.entriesByHeadwords).toHaveBeenCalledWith(
      Array.from({ length: 100 }, (_, i) => `term ${i}`),
    );
    expect(unit.entryByHeadword).not.toHaveBeenCalled();
    expect(unit.createEntry).not.toHaveBeenCalled();
    expect(unit.createSense).not.toHaveBeenCalled();
  });
  it('preview distinguishes existing entry/sense, emits row errors and never writes', async () => {
    const { unit, port } = fake();
    unit.entriesByHeadwords.mockResolvedValue(
      new Map([
        [
          'apple',
          {
            id: 'entry',
            status: 'DRAFT',
            ipa: null,
            senses: [{ id: 'sense', meaningVi: 'quả táo', cefrLevel: 'A1' }],
          },
        ],
      ]),
    );
    const rows = await inspectRows(
      port,
      parseImport({
        format: 'JSON',
        rows: [
          candidate,
          { ...candidate, meaningVi: 'cây' },
          { ...candidate, cefrLevel: 'B1' },
        ],
      }),
      'A1',
    );
    expect(rows[0].existing?.senseIds).toEqual(['sense']);
    expect(rows[1].existing?.senseIds).toEqual([]);
    expect(rows[2].status).toBe('INVALID');
    expect(summary(rows)).toMatchObject({
      total: 3,
      valid: 2,
      invalid: 1,
      warnings: 3,
      duplicates: 3,
    });
    expect(unit.createEntry).not.toHaveBeenCalled();
    expect(unit.createSense).not.toHaveBeenCalled();
  });
  it('requires confirmations and revalidates frozen candidate', () => {
    expect(() =>
      assertDecision(frozen(), { ...decision, confirmCefr: undefined }),
    ).toThrow(RowFailure);
    expect(() =>
      assertDecision(
        frozen({ candidate: { ...candidate, meaningVi: 2 } }),
        decision,
      ),
    ).toThrow(RowFailure);
    expect(() =>
      assertDecision(frozen(), { ...decision, senseId: 'sense' }),
    ).toThrow(RowFailure);
    expect(() =>
      assertDecision(frozen(), { rowId: 'row', action: 'SKIP' }),
    ).not.toThrow();
  });
  it('ignores prior transient commit errors when retrying a valid frozen row', () => {
    expect(() =>
      assertDecision(
        frozen({
          diagnostics: [
            {
              ...diagnostic(
                'row',
                'DATABASE_UNAVAILABLE',
                'Retry.',
                'ERROR',
                'COMMIT',
                true,
              ),
            },
          ],
        }),
        decision,
      ),
    ).not.toThrow();
  });
  it('creates only DRAFT records, associations, result and audit', async () => {
    const { unit, port } = fake();
    const result = await writeRow(
      port,
      'admin',
      'batch',
      'topic',
      frozen(),
      decision,
      [],
    );
    expect(unit.createEntry).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DRAFT', normalizedHeadword: 'apple' }),
    );
    expect(unit.createSense).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DRAFT', cefrLevel: 'A1' }),
    );
    expect(unit.addAssociation).toHaveBeenCalledWith(
      expect.objectContaining({ displayOrder: 0 }),
    );
    expect(result).toMatchObject({
      entryId: 'entry',
      senseId: 'sense',
      topicId: 'topic',
      associationCreated: true,
    });
    expect(unit.audit).toHaveBeenCalled();
  });
  it('enforces topic capacity and level again at the row transaction boundary', async () => {
    const { unit, port } = fake();
    unit.topic.mockResolvedValue({
      id: 'topic',
      status: 'DRAFT',
      cefrLevel: 'A1',
      vocabulary: Array.from({ length: 100 }, (_, index) => ({
        vocabularySenseId: `other${index}`,
        displayOrder: index,
      })),
    });
    await expect(
      writeRow(port, 'admin', 'batch', 'topic', frozen(), decision, []),
    ).rejects.toMatchObject({
      diagnostic: { code: 'TOPIC_CAPACITY_EXCEEDED' },
    });
    expect(unit.addAssociation).not.toHaveBeenCalled();
    unit.topic.mockResolvedValue({
      id: 'topic',
      status: 'DRAFT',
      cefrLevel: 'B1',
      vocabulary: [],
    });
    await expect(
      writeRow(port, 'admin', 'batch', 'topic', frozen(), decision, []),
    ).rejects.toMatchObject({ diagnostic: { code: 'CEFR_MISMATCH' } });
  });
  it.each(['PUBLISHED', 'ARCHIVED'])(
    'blocks target status %s without creating content',
    async (status) => {
      const { unit, port } = fake();
      unit.topic.mockResolvedValue({ status, cefrLevel: 'A1', vocabulary: [] });
      await expect(
        writeRow(port, 'admin', 'batch', 'topic', frozen(), decision, []),
      ).rejects.toMatchObject({ diagnostic: { code: 'TOPIC_NOT_DRAFT' } });
      expect(unit.createEntry).not.toHaveBeenCalled();
    },
  );
  it('rejects existing entry without explicit identity and refuses overwrite', async () => {
    const { unit, port } = fake();
    unit.entryByHeadword.mockResolvedValue({
      id: 'entry',
      normalizedHeadword: 'apple',
      status: 'PUBLISHED',
      ipa: 'old',
      senses: [],
    });
    await expect(
      writeRow(port, 'admin', 'batch', 'topic', frozen(), decision, []),
    ).rejects.toMatchObject({ diagnostic: { code: 'ROW_CONFLICT' } });
    await expect(
      writeRow(
        port,
        'admin',
        'batch',
        'topic',
        frozen({ candidate: { ...candidate, ipa: 'new' } }),
        {
          ...decision,
          entryId: 'entry',
          confirmedFields: [...decision.confirmedFields!, 'ipa'],
        },
        [],
      ),
    ).rejects.toMatchObject({ diagnostic: { code: 'ENTRY_CONFLICT' } });
  });
  it('reuses a confirmed exact sense without changing existing association order', async () => {
    const { unit, port } = fake();
    unit.topic.mockResolvedValue({
      id: 'topic',
      status: 'DRAFT',
      cefrLevel: 'A1',
      vocabulary: [{ vocabularySenseId: 'sense', displayOrder: 12 }],
    });
    unit.entryByHeadword.mockResolvedValue({
      id: 'entry',
      normalizedHeadword: 'apple',
      status: 'PUBLISHED',
      ipa: null,
      senses: [],
    });
    unit.senseByIdentity.mockResolvedValue({
      id: 'sense',
      ...candidate,
      status: 'PUBLISHED',
    });
    const result = await writeRow(
      port,
      'admin',
      'batch',
      'topic',
      frozen(),
      { ...decision, action: 'REUSE', entryId: 'entry', senseId: 'sense' },
      [],
    );
    expect(result.associationCreated).toBe(false);
    expect(unit.createEntry).not.toHaveBeenCalled();
    expect(unit.createSense).not.toHaveBeenCalled();
    expect(unit.addAssociation).not.toHaveBeenCalled();
  });
});

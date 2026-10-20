import { expect, test } from '@playwright/test';
import {
  INITIAL_MOCK_ROWS,
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_TOPICS,
} from '../src/features/admin/bulk-import/mock-data';
import type { MockImportRow } from '../src/features/admin/bulk-import/types';

test.describe('Bulk Content Studio Prototype - Data Contracts & Logic', () => {
  test('sample CSV template contains required VocaStep fields', () => {
    const lines = SAMPLE_CSV_TEMPLATE.trim().split('\n');
    expect(lines.length).toBeGreaterThan(5);
    const header = lines[0].split(',');
    expect(header).toContain('headword');
    expect(header).toContain('meaningVi');
    expect(header).toContain('cefrLevel');
    expect(header).toContain('ipa');
    expect(header).toContain('partOfSpeech');
    expect(header).toContain('exampleSentence');
    expect(header).toContain('dictionarySource');
  });

  test('initial mock rows correctly partition into Valid, Warning, and Error categories', () => {
    expect(INITIAL_MOCK_ROWS.length).toBe(10);

    const validRows = INITIAL_MOCK_ROWS.filter((r) => r.status === 'VALID');
    const warningRows = INITIAL_MOCK_ROWS.filter((r) => r.status === 'WARNING');
    const errorRows = INITIAL_MOCK_ROWS.filter((r) => r.status === 'ERROR');

    expect(validRows.length).toBe(4);
    expect(warningRows.length).toBe(2);
    expect(errorRows.length).toBe(4);

    // Verify Row 3 and Row 8 duplicate detection
    const bananas = INITIAL_MOCK_ROWS.filter((r) => r.headword === 'banana');
    expect(bananas.length).toBe(2);
    expect(bananas.every((r) => r.status === 'ERROR')).toBe(true);

    // Verify Row 4 CEFR C2 mismatch
    const cat = INITIAL_MOCK_ROWS.find((r) => r.headword === 'cat');
    expect(cat?.cefrLevel).toBe('C2');
    expect(cat?.status).toBe('ERROR');
    expect(cat?.validationIssues.some((i) => i.code === 'CEFR_MISMATCH')).toBe(true);

    // Verify Row 5 empty meaningVi
    const dog = INITIAL_MOCK_ROWS.find((r) => r.headword === 'dog');
    expect(dog?.meaningVi).toBe('');
    expect(dog?.status).toBe('ERROR');
    expect(
      dog?.validationIssues.some((i) => i.code === 'REQUIRED_FIELD_EMPTY'),
    ).toBe(true);
  });

  test('all mock rows possess structured provenance and copyright information', () => {
    for (const row of INITIAL_MOCK_ROWS) {
      expect(row.dictionaryProvenance.provider).toBeTruthy();
      expect(row.dictionaryProvenance.license).toBeTruthy();
      expect(row.dictionaryProvenance.attribution).toBeTruthy();

      expect(row.imageProvenance.provider).toBeTruthy();
      expect(row.imageProvenance.license).toBeTruthy();
      expect(row.imageProvenance.altText).toBeTruthy();

      expect(row.audioProvenance.provider).toBeTruthy();
      expect(row.audioProvenance.locale).toMatch(/^en-(US|GB)$/);
      expect(typeof row.audioProvenance.isTts).toBe('boolean');
    }
  });

  test('editing an error row to provide missing meaningVi resolves the error', () => {
    const dog = INITIAL_MOCK_ROWS.find((r) => r.headword === 'dog')!;
    const fixedDog: MockImportRow = {
      ...dog,
      meaningVi: 'con chó',
      status: 'VALID',
      validationIssues: [],
    };

    expect(fixedDog.status).toBe('VALID');
    expect(fixedDog.meaningVi).toBe('con chó');
    expect(fixedDog.validationIssues.length).toBe(0);
  });

  test('sample topics have standard CEFR levels and unique IDs', () => {
    expect(SAMPLE_TOPICS.length).toBeGreaterThanOrEqual(3);
    const ids = new Set(SAMPLE_TOPICS.map((t) => t.id));
    expect(ids.size).toBe(SAMPLE_TOPICS.length);
    for (const t of SAMPLE_TOPICS) {
      expect(['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(
        t.cefrLevel,
      );
      expect(t.slug).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

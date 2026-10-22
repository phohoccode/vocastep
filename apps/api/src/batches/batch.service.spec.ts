import { batchSummary } from './batch.service';
import type { BatchRecord } from './batch.repository';
import { strictImportOutcome } from './batch.error';
const row: BatchRecord = {
  id: 'batch',
  type: 'IMPORT',
  ownerId: 'owner',
  source: 'SELF_AUTHORED',
  status: 'PARTIAL_FAILED',
  createdAt: new Date(0),
  updatedAt: new Date(0),
  expiresAt: null,
  topicId: null,
  entryId: null,
  senseId: null,
  mediaId: null,
  errorCode: null,
  revision: 2,
};
describe('dashboard persisted outcome projection', () => {
  it('keeps warning rows separate from additive terminal counters and suppresses retry during running', () => {
    const counts = {
      batchId: 'batch',
      total: 10n,
      succeeded: 4n,
      failed: 2n,
      skipped: 1n,
      warnings: 3n,
      retryable: 1n,
    };
    expect(batchSummary(row, counts).counts).toEqual({
      total: 10,
      succeeded: 4,
      failed: 2,
      skipped: 1,
      warnings: 3,
      retryable: 1,
      processed: 7,
      pending: 3,
    });
    expect(batchSummary(row, counts).commands[0].action).toBe('RETRY_FAILED');
    expect(
      batchSummary({ ...row, status: 'RUNNING' }, counts).commands,
    ).toEqual([]);
  });
  it.each([
    ['ACCEPTED', 1, 0, 0],
    ['REJECTED', 0, 1, 0],
    ['NO_MATCH', 0, 1, 0],
    ['FAILED', 0, 0, 0],
    ['FETCHING', 0, 0, 1],
    ['CANDIDATES_AVAILABLE', 0, 0, 1],
  ])(
    'maps enrichment %s to one persisted item',
    (status, succeeded, skipped, pending) => {
      expect(
        batchSummary({ ...row, type: 'ENRICHMENT', status }).counts,
      ).toMatchObject({ total: 1, succeeded, skipped, pending });
    },
  );
  it('rejects partial/failed commands but returns the identical successful receipt', () => {
    expect(() => strictImportOutcome({ status: 'FAILED' })).toThrow();
    expect(() => strictImportOutcome({ status: 'PARTIAL_FAILED' })).toThrow();
    const receipt = { status: 'SUCCEEDED' };
    expect(strictImportOutcome(receipt)).toBe(receipt);
  });
});

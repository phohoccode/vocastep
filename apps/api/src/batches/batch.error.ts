import { HttpException } from '@nestjs/common';
/** A persisted outcome, not rollback: clients inspect existing batch/row reads. */
export class BatchItemsFailedException extends HttpException {
  readonly code = 'BATCH_ITEMS_FAILED';
  constructor() {
    super(
      'Some batch items failed; reload the batch and inspect row diagnostics before retrying.',
      409,
    );
  }
}
export function strictImportOutcome<T>(result: T): T {
  if (
    result &&
    typeof result === 'object' &&
    'status' in result &&
    (result.status === 'FAILED' || result.status === 'PARTIAL_FAILED')
  )
    throw new BatchItemsFailedException();
  return result;
}

import { isUUID } from 'class-validator';
import { invalid } from '../admin/content-errors';
export function importActionKey(key: string | undefined): string {
  if (!key || !isUUID(key))
    invalid(
      'Idempotency-Key',
      'INVALID_IDEMPOTENCY_KEY',
      'A UUID Idempotency-Key header is required.',
    );
  return key.toLowerCase();
}

import { adminImportApi } from '@/lib/admin-import-api';
import { PAGE_SIZE } from './import-logic';

type AuthenticatedCall = <T>(
  operation: (token: string) => Promise<T>,
) => Promise<T>;

// Keep the existing sequential page order and fail the whole read on page errors.
// Callers retain their own fallback, pending-operation and state-update policies.
export async function loadAllImportRows(
  callAdmin: AuthenticatedCall,
  batchId: string,
) {
  const first = await callAdmin((token) =>
    adminImportApi.rows(token, batchId, { page: 1, limit: PAGE_SIZE }),
  );
  const rows = [...first.data];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    const next = await callAdmin((token) =>
      adminImportApi.rows(token, batchId, { page, limit: PAGE_SIZE }),
    );
    rows.push(...next.data);
  }
  return rows;
}

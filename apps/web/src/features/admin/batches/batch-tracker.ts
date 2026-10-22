'use client';

export interface TrackedBatchInfo {
  batchId: string;
  createdAt: number;
  topicTitle?: string;
  topicId?: string;
  totalRows?: number;
}

// In-memory session tracking (strict zero-storage security policy compliant)
const inMemoryTrackedBatches: TrackedBatchInfo[] = [];

/**
 * Retrieves tracked batch IDs and metadata from in-memory session cache.
 */
export function getTrackedBatches(): TrackedBatchInfo[] {
  return [...inMemoryTrackedBatches];
}

/**
 * Saves a batch to the tracked list in memory.
 */
export function addTrackedBatch(
  batchId: string,
  metadata?: {
    topicTitle?: string;
    topicId?: string;
    totalRows?: number;
  },
): void {
  if (!batchId) return;
  const index = inMemoryTrackedBatches.findIndex((b) => b.batchId === batchId);
  const info: TrackedBatchInfo = {
    batchId,
    createdAt: Date.now(),
    topicTitle: metadata?.topicTitle,
    topicId: metadata?.topicId,
    totalRows: metadata?.totalRows,
  };

  if (index >= 0) {
    inMemoryTrackedBatches[index] = info;
  } else {
    inMemoryTrackedBatches.unshift(info);
    if (inMemoryTrackedBatches.length > 50) {
      inMemoryTrackedBatches.pop();
    }
  }
}

/**
 * Removes a batch from the tracked list.
 */
export function removeTrackedBatch(batchId: string): void {
  if (!batchId) return;
  const index = inMemoryTrackedBatches.findIndex((b) => b.batchId === batchId);
  if (index >= 0) {
    inMemoryTrackedBatches.splice(index, 1);
  }
}

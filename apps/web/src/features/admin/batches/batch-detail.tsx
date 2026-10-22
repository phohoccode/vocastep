'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EmptyState,
  Loading,
  PageHeading,
  Pagination,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { useAuth } from '@/components/auth-provider';
import { adminImportApi } from '@/lib/admin-import-api';
import { ApiClientError } from '@/lib/api-client';
import type {
  ImportBatchView,
  ImportPersistedRow,
} from '@/lib/admin-import-contracts';

function translateDiagnosticCode(code: string): string {
  switch (code) {
    case 'REQUIRED_FIELD':
      return 'Thiếu trường dữ liệu bắt buộc';
    case 'INVALID_CEFR':
      return 'Cấp độ CEFR không hợp lệ';
    case 'INVALID_TYPE':
      return 'Kiểu dữ liệu không đúng';
    case 'INVALID_FIELD':
      return 'Trường không hợp lệ';
    case 'UNKNOWN_FIELD':
      return 'Trường không xác định trong tệp';
    case 'DUPLICATE_ROW_ID':
      return 'Trùng lặp mã định danh dòng';
    case 'DUPLICATE_IN_FILE':
      return 'Trùng lặp từ vựng trong cùng tệp';
    case 'CEFR_MISMATCH':
      return 'Cấp độ CEFR không khớp với chủ đề';
    case 'ENTRY_EXISTS':
      return 'Từ vựng đã tồn tại trong cơ sở dữ liệu';
    case 'SENSE_EXISTS':
      return 'Nghĩa từ vựng đã tồn tại';
    case 'IPA_CONFLICT':
      return 'Xung đột phiên âm IPA';
    case 'ARCHIVED_ENTRY':
      return 'Từ vựng đã bị lưu trữ';
    case 'MEDIA_MISSING':
      return 'Chưa có hình ảnh hoặc âm thanh đã duyệt';
    default:
      return code;
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface PendingRetryOperation {
  batchId: string;
  expectedRevision: number;
  rowIds: string[];
  idempotencyKey: string;
}

export function BatchDetail({ batchId }: { batchId: string }) {
  const { session } = useAuth();

  const [batch, setBatch] = useState<ImportBatchView | null>(null);
  const [rows, setRows] = useState<ImportPersistedRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination & Server-side filtering
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRows, setTotalRows] = useState(0);
  const [rowFilter, setRowFilter] = useState<string>('ALL');

  // Copy helper
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Single-row retry state
  const [retryingRowId, setRetryingRowId] = useState<string | null>(null);
  const [rowRetryFeedback, setRowRetryFeedback] = useState<string | null>(null);

  // Batch retry state
  const [isBatchRetryModalOpen, setIsBatchRetryModalOpen] = useState(false);
  const [serverRetryableRowIds, setServerRetryableRowIds] = useState<string[]>(
    [],
  );
  const [isLoadingRetryableIds, setIsLoadingRetryableIds] = useState(false);
  const [isBatchRetrying, setIsBatchRetrying] = useState(false);
  const [batchRetryMessage, setBatchRetryMessage] = useState<string | null>(
    null,
  );

  // Lost response / Reconciliation state (ISSUE-06)
  const [lostOperation, setLostOperation] =
    useState<PendingRetryOperation | null>(null);

  const loadBatchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // 1. Fetch batch summary
      const batchRes = await session.authenticated((token) =>
        adminImportApi.get(token, batchId),
      );
      setBatch(batchRes.data);

      // 2. Map rowFilter to server status query parameter
      const statusParam =
        rowFilter === 'ALL'
          ? undefined
          : rowFilter === 'COMMITTED'
            ? 'COMMITTED_DRAFT'
            : rowFilter === 'FAILED'
              ? 'FAILED'
              : rowFilter === 'WARNING'
                ? 'NEEDS_REVIEW'
                : rowFilter === 'SKIPPED'
                  ? 'SKIPPED'
                  : undefined;

      // 3. Fetch server-filtered paginated rows (limit 50)
      const rowsRes = await session.authenticated((token) =>
        adminImportApi.rows(token, batchId, {
          page,
          limit: 50,
          status: statusParam,
        }),
      );
      setRows(rowsRes.data);
      setTotalPages(rowsRes.meta.totalPages || 1);
      setTotalRows(rowsRes.meta.total);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        if (err.status === 404) {
          setError(
            '404 — Không tìm thấy đợt nhập này. Đợt nhập có thể không tồn tại hoặc thuộc về quản trị viên khác.',
          );
        } else if (err.status === 403) {
          setError(
            '403 — Bạn không có quyền truy cập hoặc chỉnh sửa đợt nhập này.',
          );
        } else {
          setError(err.message || 'Lỗi khi tải dữ liệu đợt nhập từ máy chủ.');
        }
      } else {
        setError('Không thể kết nối máy chủ để tải dữ liệu đợt nhập.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [session, batchId, page, rowFilter]);

  useEffect(() => {
    void loadBatchData();
  }, [loadBatchData]);

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Open batch retry modal and discover ALL retryable rows across the entire batch
  const handleOpenBatchRetryModal = async () => {
    setIsBatchRetryModalOpen(true);
    setIsLoadingRetryableIds(true);
    setBatchRetryMessage(null);
    try {
      const ids = await session.authenticated((token) =>
        adminImportApi.fetchAllRetryableRowIds(token, batchId),
      );
      setServerRetryableRowIds(ids);
    } catch {
      // Fail closed: do not silently fall back to visible page rows for a whole-batch retry
      setBatchRetryMessage(
        'Không thể tải danh sách dòng lỗi từ máy chủ để chạy lại toàn bộ đợt. Vui lòng tải lại trang hoặc kiểm tra kết nối mạng.',
      );
      setServerRetryableRowIds([]);
    } finally {
      setIsLoadingRetryableIds(false);
    }
  };

  // Single-row retry handler
  const handleRetrySingleRow = async (rowId: string) => {
    if (!batch) return;
    setRetryingRowId(rowId);
    setRowRetryFeedback(null);

    const idempotencyKey = generateUuid();
    const op: PendingRetryOperation = {
      batchId,
      expectedRevision: batch.revision,
      rowIds: [rowId],
      idempotencyKey,
    };

    try {
      const res = await session.authenticated((token) =>
        adminImportApi.retry(
          token,
          batchId,
          {
            expectedRevision: op.expectedRevision,
            rowIds: op.rowIds,
          },
          op.idempotencyKey,
        ),
      );
      if (res.data.status === 'SUCCEEDED') {
        setRowRetryFeedback('Đã thử lại dòng thành công!');
      } else if (res.data.status === 'PARTIAL_FAILED') {
        setRowRetryFeedback(
          'Thử lại hoàn tất một phần (PARTIAL_FAILED): Dòng vẫn còn lỗi chẩn đoán.',
        );
      } else {
        setRowRetryFeedback(`Kết quả thử lại dòng: ${res.data.status}.`);
      }
      setLostOperation(null);
      await loadBatchData();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          // BATCH_ITEMS_FAILED or revision conflict
          setRowRetryFeedback(
            `Máy chủ ghi nhận kết quả: ${err.message || 'Dòng vẫn chưa thỏa mãn điều kiện commit'}.`,
          );
          setLostOperation(null);
          await loadBatchData();
        } else {
          setRowRetryFeedback(`Lỗi: ${err.message || 'Thử lại dòng thất bại'}`);
        }
      } else {
        // Network timeout / lost response: record pending operation for safe replay
        setLostOperation(op);
        setRowRetryFeedback(
          'Mất kết nối với máy chủ khi gửi lệnh thử lại. Vui lòng kiểm tra mục "CẦN ĐỐI SOÁT".',
        );
      }
    } finally {
      setRetryingRowId(null);
    }
  };

  // Batch retry execution handler with chunking (<= 100) and strict response handling
  const handleExecuteBatchRetry = async () => {
    if (!batch || serverRetryableRowIds.length === 0) return;
    setIsBatchRetrying(true);
    setBatchRetryMessage(null);

    const targetRowIds = [...serverRetryableRowIds];
    const CHUNK_SIZE = 100;
    let completedChunks = 0;
    let partialFailureEncountered = false;

    try {
      let currentRevision = batch.revision;

      for (let i = 0; i < targetRowIds.length; i += CHUNK_SIZE) {
        const chunk = targetRowIds.slice(i, i + CHUNK_SIZE);
        const idempotencyKey = generateUuid();
        const op: PendingRetryOperation = {
          batchId,
          expectedRevision: currentRevision,
          rowIds: chunk,
          idempotencyKey,
        };

        try {
          const res = await session.authenticated((token) =>
            adminImportApi.retry(
              token,
              batchId,
              {
                expectedRevision: op.expectedRevision,
                rowIds: op.rowIds,
              },
              op.idempotencyKey,
            ),
          );

          if (
            res.data.status === 'PARTIAL_FAILED' ||
            res.data.status === 'FAILED'
          ) {
            partialFailureEncountered = true;
          }
          currentRevision = res.data.revision;
          completedChunks += 1;
        } catch (chunkErr: unknown) {
          if (chunkErr instanceof ApiClientError && chunkErr.status === 409) {
            // Strict Stage 6 outcome: BATCH_ITEMS_FAILED (some rows failed, successful rows committed)
            partialFailureEncountered = true;
            completedChunks += 1;
          } else {
            // Transport / network failure: store lost operation for replay
            setLostOperation(op);
            throw chunkErr;
          }
        }
      }

      setIsBatchRetryModalOpen(false);
      setLostOperation(null);

      if (partialFailureEncountered) {
        setBatchRetryMessage(
          `Đã hoàn tất xử lý ${completedChunks} đợt. Một số dòng vẫn còn lỗi; vui lòng kiểm tra danh sách chẩn đoán bên dưới.`,
        );
      } else {
        setBatchRetryMessage(
          `Đã chạy lại thành công ${targetRowIds.length} dòng lỗi! Dữ liệu đợt nhập đã được cập nhật.`,
        );
      }

      await loadBatchData();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setBatchRetryMessage(
          `Lỗi khi chạy lại hàng loạt: ${err.message || 'Yêu cầu bị từ chối'}`,
        );
      } else {
        setBatchRetryMessage(
          'Mất kết nối mạng trong quá trình gửi lệnh thử lại. Vui lòng đối soát trạng thái.',
        );
      }
    } finally {
      setIsBatchRetrying(false);
    }
  };

  // Safe replay handler for lost response (replays EXACT same key and body)
  const handleReplayLostOperation = async () => {
    if (!lostOperation) return;
    setIsBatchRetrying(true);
    try {
      const res = await session.authenticated((token) =>
        adminImportApi.retry(
          token,
          lostOperation.batchId,
          {
            expectedRevision: lostOperation.expectedRevision,
            rowIds: lostOperation.rowIds,
          },
          lostOperation.idempotencyKey,
        ),
      );
      if (res.data.status === 'SUCCEEDED') {
        setBatchRetryMessage(
          'Đã nhận phản hồi và đối soát biên nhận thành công!',
        );
      } else if (res.data.status === 'PARTIAL_FAILED') {
        setBatchRetryMessage(
          'Biên nhận đối soát: Đợt chạy hoàn tất một phần (PARTIAL_FAILED). Một số dòng vẫn còn lỗi.',
        );
      } else {
        setBatchRetryMessage(
          `Biên nhận đối soát: Trạng thái ${res.data.status}.`,
        );
      }
      setLostOperation(null);
      await loadBatchData();
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.status === 409) {
        setBatchRetryMessage(
          'Máy chủ ghi nhận kết quả đợt chạy: một số dòng đã thất bại.',
        );
        setLostOperation(null);
        await loadBatchData();
      } else {
        setBatchRetryMessage(
          'Vẫn chưa thể kết nối tới máy chủ. Bạn có thể thử lại sau hoặc tải lại trạng thái.',
        );
      }
    } finally {
      setIsBatchRetrying(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCEEDED':
      case 'COMMITTED_DRAFT':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-xs font-semibold gap-1">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>Đã ghi DRAFT</span>
          </Badge>
        );
      case 'REUSED':
        return (
          <Badge className="bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-300 text-xs font-semibold gap-1">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>Tái sử dụng (REUSED)</span>
          </Badge>
        );
      case 'PARTIAL_FAILED':
        return (
          <Badge className="bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 text-xs font-semibold gap-1">
            <AlertTriangle className="size-3.5" aria-hidden />
            <span>Thất bại một phần</span>
          </Badge>
        );
      case 'FAILED':
      case 'INVALID':
        return (
          <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-xs font-semibold gap-1">
            <XCircle className="size-3.5" aria-hidden />
            <span>Thất bại (FAILED)</span>
          </Badge>
        );
      case 'SKIPPED':
        return (
          <Badge className="bg-muted text-text-muted border-border text-xs font-semibold">
            Bỏ qua (SKIPPED)
          </Badge>
        );
      case 'RUNNING':
        return (
          <Badge className="bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-300 text-xs font-semibold gap-1 animate-pulse">
            <RefreshCw className="size-3.5 animate-spin" aria-hidden />
            <span>Đang thực thi</span>
          </Badge>
        );
      default:
        return (
          <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-xs font-semibold">
            {status}
          </Badge>
        );
    }
  };

  const hasFailedRows = (batch?.counts?.FAILED ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Top Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/content/batches"
            className="flex size-9 items-center justify-center rounded-xl border border-border/80 bg-surface text-text-muted hover:text-foreground transition-colors shadow-2xs"
            title="Trở về danh sách đợt nhập"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <PageHeading
            step="Content Studio · Đợt nhập"
            title="Chi tiết & Xử lý sự cố đợt nhập"
          >
            <p className="font-mono text-xs text-text-muted">{batchId}</p>
          </PageHeading>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            className={`${secondaryButton} gap-2 shadow-xs`}
            onClick={() => void loadBatchData()}
            disabled={isLoading}
          >
            <RefreshCw
              aria-hidden
              className={`size-4 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>Làm mới dữ liệu</span>
          </Button>

          {(batch?.allowedActions?.includes('RETRY') || hasFailedRows) && (
            <Button
              type="button"
              className={`${primaryButton} gap-2 shadow-xs cursor-pointer`}
              onClick={() => void handleOpenBatchRetryModal()}
            >
              <RotateCcw className="size-4" aria-hidden />
              <span>Chạy lại các dòng lỗi (Batch Retry)</span>
            </Button>
          )}
        </div>
      </div>

      {/* Lost Response Reconciliation Card (ISSUE-06) */}
      {lostOperation && (
        <Card className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 text-xs shadow-xs space-y-3">
          <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-200">
            <AlertTriangle className="size-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                CẦN ĐỐI SOÁT — Phản hồi thử lại chưa được máy chủ xác nhận
              </p>
              <p className="text-text-muted mt-0.5 leading-relaxed">
                Yêu cầu thử lại cho{' '}
                <strong>{lostOperation.rowIds.length} dòng</strong> đã được gửi
                đi nhưng kết nối mạng bị gián đoạn. Để bảo đảm tính lũy thừa
                (Idempotency) và tránh nhân bản lượt thử, vui lòng gửi lại biên
                nhận ban đầu hoặc tải lại trạng thái thực tế từ máy chủ.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-300/40">
            <Button
              type="button"
              size="sm"
              disabled={isBatchRetrying}
              onClick={() => void handleReplayLostOperation()}
              className={`${primaryButton} text-xs h-8 gap-1.5`}
            >
              <RotateCcw
                className={`size-3.5 ${isBatchRetrying ? 'animate-spin' : ''}`}
              />
              <span>Gửi lại biên nhận ban đầu (Replay)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLostOperation(null);
                void loadBatchData();
              }}
              className="h-8 text-xs rounded-xl"
            >
              Bỏ qua & Tải lại từ máy chủ
            </Button>
          </div>
        </Card>
      )}

      {/* Error Feedback Banners */}
      {batchRetryMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-xs font-semibold text-primary shadow-2xs"
        >
          <span>{batchRetryMessage}</span>
          <button
            type="button"
            onClick={() => setBatchRetryMessage(null)}
            className="text-primary/70 hover:text-primary cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {rowRetryFeedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-3 text-xs font-semibold text-foreground shadow-2xs"
        >
          <span>{rowRetryFeedback}</span>
          <button
            type="button"
            onClick={() => setRowRetryFeedback(null)}
            className="text-text-muted hover:text-foreground cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Main Content State */}
      {isLoading ? (
        <Loading>Đang tải chi tiết đợt nhập từ máy chủ…</Loading>
      ) : error ? (
        <Card className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ShieldAlert className="size-7" aria-hidden />
          </span>
          <h2 className="text-xl font-extrabold text-foreground">
            Không thể tải đợt nhập
          </h2>
          <p className="text-sm text-text-muted max-w-md mx-auto leading-relaxed">
            {error}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              className={secondaryButton}
              onClick={() => void loadBatchData()}
            >
              Thử lại
            </Button>
            <Link href="/admin/content/batches" className={primaryButton}>
              Trở về danh sách đợt nhập
            </Link>
          </div>
        </Card>
      ) : !batch ? (
        <EmptyState>
          <p className="font-semibold text-foreground text-sm">
            Không tìm thấy dữ liệu
          </p>
          <p className="text-xs text-text-muted mt-1">
            Máy chủ không trả về thông tin đợt nhập.
          </p>
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {/* Batch Summary Card */}
          <Card className="rounded-2xl border border-border/80 bg-surface/95 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                    Mã đợt nhập:
                  </span>
                  <span className="font-mono text-sm font-bold text-foreground">
                    {batch.batchId}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(batch.batchId, 'batchId')}
                    className="text-text-muted hover:text-foreground p-1 rounded-md transition-colors"
                    title="Sao chép"
                  >
                    {copiedKey === 'batchId' ? (
                      <Check className="size-3.5 text-success" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-text-muted">
                  Tạo lúc:{' '}
                  <strong>
                    {new Date(batch.createdAt).toLocaleString('vi-VN')}
                  </strong>{' '}
                  · Cập nhật lần cuối:{' '}
                  <strong>
                    {new Date(batch.updatedAt).toLocaleString('vi-VN')}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-3">
                {renderStatusBadge(batch.status)}
                <span className="rounded-full bg-surface border border-border px-3 py-1 font-mono text-xs font-bold text-foreground shadow-2xs">
                  Revision: r{batch.revision}
                </span>
              </div>
            </div>

            {/* Counters Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Tổng số dòng
                </p>
                <p className="font-extrabold text-foreground text-lg mt-0.5">
                  {batch.counts.totalRows}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-300/40 bg-emerald-50/20 dark:bg-emerald-950/20 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Đã ghi DRAFT
                </p>
                <p className="font-extrabold text-emerald-700 text-lg mt-0.5">
                  {batch.counts.COMMITTED_DRAFT ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-indigo-300/40 bg-indigo-50/20 dark:bg-indigo-950/20 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Tái sử dụng
                </p>
                <p className="font-extrabold text-indigo-700 text-lg mt-0.5">
                  {batch.counts.REUSED ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-destructive">
                  Thất bại
                </p>
                <p className="font-extrabold text-destructive text-lg mt-0.5">
                  {(batch.counts.FAILED ?? 0) + (batch.counts.INVALID ?? 0)}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Bỏ qua (SKIP)
                </p>
                <p className="font-extrabold text-text-muted text-lg mt-0.5">
                  {batch.counts.SKIPPED ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Chờ xử lý (QUEUED)
                </p>
                <p className="font-extrabold text-text-muted text-lg mt-0.5">
                  {batch.counts.QUEUED ?? 0}
                </p>
              </div>
            </div>

            {/* Target Topic and Policy Info */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-text-muted border-t border-border/40">
              <div className="flex items-center gap-2">
                <span>Chủ đề đích:</span>
                {batch.topicId ? (
                  <Link
                    href={`/admin/content/topics/${encodeURIComponent(batch.topicId)}`}
                    className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                  >
                    <FolderOpen className="size-3.5" aria-hidden />
                    <span>{batch.topicId}</span>
                    <ExternalLink className="size-3" aria-hidden />
                  </Link>
                ) : (
                  <span className="font-semibold text-foreground">
                    Chưa gắn chủ đề
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <span>
                  Chính sách: <strong>{batch.policyVersion}</strong>
                </span>
                <span>
                  Hành động cho phép:{' '}
                  <strong>{batch.allowedActions.join(', ') || 'Không'}</strong>
                </span>
              </div>
            </div>
          </Card>

          {/* Row Filter Bar (Server-side) */}
          <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface/90 p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <label
                htmlFor="row-filter-select"
                className="text-xs font-bold text-text-muted uppercase tracking-wider shrink-0"
              >
                Lọc danh sách dòng (Server):
              </label>
              <NativeSelect
                id="row-filter-select"
                value={rowFilter}
                onChange={(e) => {
                  setRowFilter(e.target.value);
                  setPage(1);
                }}
                className="h-8 text-xs rounded-xl border-border/80"
              >
                <option value="ALL">
                  Tất cả các dòng ({batch.counts.totalRows})
                </option>
                <option value="COMMITTED">
                  Đã ghi thành công (COMMITTED/REUSED)
                </option>
                <option value="FAILED">Thất bại / Lỗi (FAILED/INVALID)</option>
                <option value="WARNING">Có cảnh báo (NEEDS_REVIEW)</option>
                <option value="SKIPPED">Đã bỏ qua (SKIPPED)</option>
              </NativeSelect>
            </div>

            <div className="text-xs text-text-muted">
              Hiển thị: <strong>{rows.length}</strong> / {totalRows} dòng (Trang{' '}
              {page}/{totalPages})
            </div>
          </Card>

          {/* Rows List / Table */}
          {rows.length === 0 ? (
            <EmptyState>
              <p className="font-semibold text-foreground text-sm">
                Không có dòng nào phù hợp
              </p>
              <p className="text-xs text-text-muted mt-1">
                Không có bản ghi nào khớp với tiêu chí lọc dòng hiện tại từ máy
                chủ.
              </p>
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const hasDiagnostics =
                  row.diagnostics && row.diagnostics.length > 0;
                const errors =
                  row.diagnostics?.filter((d) => d.severity === 'ERROR') ?? [];
                const warnings =
                  row.diagnostics?.filter((d) => d.severity === 'WARNING') ??
                  [];

                return (
                  <Card
                    key={row.id}
                    className="rounded-2xl border border-border/80 bg-surface/95 p-4 shadow-xs space-y-3 transition-all hover:border-primary/30"
                  >
                    {/* Row Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-6 items-center justify-center rounded-lg bg-muted text-[11px] font-bold text-foreground shrink-0">
                          #{row.rowNumber}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-foreground">
                            {row.candidate.headword || '(Chưa có từ)'}
                          </span>
                          {row.candidate.ipa && (
                            <span className="font-mono text-xs text-text-muted">
                              {row.candidate.ipa}
                            </span>
                          )}
                          {row.candidate.cefrLevel && (
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                              {row.candidate.cefrLevel}
                            </Badge>
                          )}
                          {row.candidate.partOfSpeech && (
                            <span className="italic text-xs text-text-muted">
                              ({row.candidate.partOfSpeech})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {renderStatusBadge(row.status)}
                        {row.retryable &&
                          row.status === 'FAILED' &&
                          row.attempts < 3 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={retryingRowId === row.id}
                              onClick={() => void handleRetrySingleRow(row.id)}
                              className="h-7 text-xs px-2.5 rounded-lg border-primary/30 text-primary hover:bg-primary/10 gap-1.5"
                            >
                              <RotateCcw
                                className={`size-3 ${
                                  retryingRowId === row.id ? 'animate-spin' : ''
                                }`}
                              />
                              <span>Thử lại dòng</span>
                            </Button>
                          )}
                      </div>
                    </div>

                    {/* Candidate Content Body */}
                    <div className="grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-text-muted">
                          Nghĩa tiếng Việt:
                        </span>{' '}
                        <span className="text-foreground font-medium">
                          {row.candidate.meaningVi || '—'}
                        </span>
                      </div>
                      {row.candidate.definitionEn && (
                        <div>
                          <span className="font-semibold text-text-muted">
                            Định nghĩa (EN):
                          </span>{' '}
                          <span className="text-foreground">
                            {row.candidate.definitionEn}
                          </span>
                        </div>
                      )}
                      {row.candidate.exampleSentence && (
                        <div className="sm:col-span-2 text-text-muted">
                          <span className="font-semibold">Ví dụ:</span> &ldquo;
                          {row.candidate.exampleSentence}&rdquo;
                          {row.candidate.exampleTranslationVi && (
                            <span className="ml-1 text-foreground">
                              ({row.candidate.exampleTranslationVi})
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Row Results (Entry, Sense IDs) */}
                    {row.result && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-emerald-300/40 bg-emerald-50/20 dark:bg-emerald-950/20 p-2 text-xs text-emerald-800 dark:text-emerald-300">
                        <span className="font-semibold">Kết quả ghi nhận:</span>
                        {row.result.entryId && (
                          <span>
                            Entry ID:{' '}
                            <strong className="font-mono">
                              {row.result.entryId}
                            </strong>
                          </span>
                        )}
                        {row.result.senseId && (
                          <span>
                            Sense ID:{' '}
                            <strong className="font-mono">
                              {row.result.senseId}
                            </strong>
                          </span>
                        )}
                        {row.result.entryCreated && (
                          <Badge className="bg-emerald-500/15 text-emerald-700 text-[10px]">
                            Tạo mới Entry
                          </Badge>
                        )}
                        {row.result.associationCreated && (
                          <Badge className="bg-emerald-500/15 text-emerald-700 text-[10px]">
                            Đã liên kết Chủ đề
                          </Badge>
                        )}
                      </div>
                    )}

                    {/* Diagnostics: Errors & Warnings */}
                    {hasDiagnostics && (
                      <div className="space-y-1.5 pt-1">
                        {errors.map((diag, i) => (
                          <div
                            key={`err-${i}`}
                            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
                          >
                            <XCircle className="size-3.5 shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-semibold">
                                {translateDiagnosticCode(diag.code)}
                              </strong>{' '}
                              <span className="opacity-90">
                                ({diag.field}):{' '}
                              </span>
                              <span>{diag.message}</span>
                            </div>
                          </div>
                        ))}

                        {warnings.map((diag, i) => (
                          <div
                            key={`warn-${i}`}
                            className="flex items-start gap-2 rounded-lg border border-amber-300/40 bg-amber-500/10 p-2 text-xs text-amber-900 dark:text-amber-300"
                          >
                            <AlertTriangle className="size-3.5 shrink-0 mt-0.5 text-amber-700" />
                            <div>
                              <strong className="font-semibold">
                                {translateDiagnosticCode(diag.code)}
                              </strong>{' '}
                              <span className="opacity-90">
                                ({diag.field}):{' '}
                              </span>
                              <span>{diag.message}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Row Footer Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted pt-1">
                      <span className="font-mono">
                        ClientRowId: {row.clientRowId}
                      </span>
                      <span>
                        Số lần thử (Attempts): <strong>{row.attempts}</strong> ·{' '}
                        Khả năng thử lại:{' '}
                        <strong>
                          {row.retryable && row.attempts < 3
                            ? 'Có'
                            : 'Không (Quá giới hạn hoặc không hỗ trợ)'}
                        </strong>
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pt-4 flex justify-center">
              <Pagination
                page={page}
                totalPages={totalPages}
                total={totalRows}
                onPage={(p: number) => setPage(p)}
              />
            </div>
          )}
        </div>
      )}

      {/* Batch Retry Confirmation Modal */}
      <Dialog
        open={isBatchRetryModalOpen}
        onOpenChange={setIsBatchRetryModalOpen}
      >
        <DialogContent className="sm:max-w-md rounded-2xl border border-border bg-background p-6 space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-foreground">
              <RotateCcw className="size-4 text-primary" aria-hidden />
              <span>Xác nhận chạy lại các dòng lỗi (Batch Retry)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted mt-1 leading-relaxed">
              Thao tác này sẽ quét toàn bộ các trang trên máy chủ và thử lại cho{' '}
              tất cả các dòng bị lỗi tạm thời (attempts &lt; 3). Các dòng đã
              hoàn thành thành công hoặc bị bỏ qua sẽ được giữ nguyên an toàn,
              không tạo dữ liệu trùng lặp.
            </DialogDescription>
          </DialogHeader>

          {batchRetryMessage && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
              <AlertTriangle
                className="size-4 shrink-0 mt-0.5 text-destructive"
                aria-hidden
              />
              <span>{batchRetryMessage}</span>
            </div>
          )}

          <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs space-y-1">
            <p className="font-semibold text-foreground">
              Chi tiết lệnh Retry:
            </p>
            <p className="text-text-muted">
              • Đợt nhập:{' '}
              <strong className="font-mono">{batch?.batchId}</strong>
            </p>
            <p className="text-text-muted">
              • Phiên bản kỳ vọng: <strong>r{batch?.revision}</strong>
            </p>
            <p className="text-text-muted">
              • Số dòng đủ điều kiện thử lại:{' '}
              {isLoadingRetryableIds ? (
                <span className="italic text-text-muted">
                  Đang kiểm tra từ máy chủ…
                </span>
              ) : (
                <strong className="text-primary">
                  {serverRetryableRowIds.length} dòng
                </strong>
              )}
            </p>
            {serverRetryableRowIds.length > 100 && (
              <p className="text-amber-800 dark:text-amber-300 text-[11px] pt-1">
                Lưu ý: Tổng số dòng vượt quá 100, hệ thống sẽ tự động chia thành{' '}
                {Math.ceil(serverRetryableRowIds.length / 100)} đợt tuần tự để
                tuân thủ quy định tải an toàn của máy chủ.
              </p>
            )}
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isBatchRetrying}
              onClick={() => setIsBatchRetryModalOpen(false)}
              className="h-8 text-xs rounded-xl"
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={
                isBatchRetrying ||
                isLoadingRetryableIds ||
                serverRetryableRowIds.length === 0
              }
              onClick={() => void handleExecuteBatchRetry()}
              className={`${primaryButton} h-8 text-xs gap-1.5`}
            >
              <RotateCcw
                className={`size-3.5 ${isBatchRetrying ? 'animate-spin' : ''}`}
              />
              <span>
                {isBatchRetrying ? 'Đang thực thi…' : 'Xác nhận chạy lại'}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

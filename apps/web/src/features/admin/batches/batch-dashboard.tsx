'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  FolderOpen,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { NativeSelect } from '@/components/ui/native-select';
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
import type { ImportBatchView } from '@/lib/admin-import-contracts';
import { getTrackedBatches } from './batch-tracker';

export function BatchDashboard() {
  const { session } = useAuth();
  const router = useRouter();

  const [batches, setBatches] = useState<ImportBatchView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isServerListingAvailable, setIsServerListingAvailable] = useState<
    boolean | null
  >(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Direct ID lookup state
  const [lookupId, setLookupId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadBatches = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // 1. First attempt to call the server listing endpoint
      const res = await session.authenticated((token) =>
        adminImportApi.batches(token, {
          page,
          limit: 20,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
        }),
      );

      setIsServerListingAvailable(true);
      setBatches(res.data);
      setTotalPages(res.meta.totalPages || 1);
      setTotalCount(res.meta.total || res.data.length);
    } catch (err: unknown) {
      if (err instanceof ApiClientError && (err.status === 404 || err.status === 405 || err.status === 501)) {
        // Backend listing endpoint not yet exposed; fall back gracefully to tracked session batches
        setIsServerListingAvailable(false);
        const tracked = getTrackedBatches();

        if (tracked.length === 0) {
          setBatches([]);
          setTotalCount(0);
          setTotalPages(1);
          return;
        }

        // Fetch live server state for each tracked batch
        const batchResults: ImportBatchView[] = [];
        for (const item of tracked.slice(0, 20)) {
          try {
            const batchRes = await session.authenticated((token) =>
              adminImportApi.get(token, item.batchId),
            );
            batchResults.push(batchRes.data);
          } catch {
            // Deleted or non-existent batch ignored
          }
        }

        setBatches(batchResults);
        setTotalCount(batchResults.length);
        setTotalPages(1);
      } else if (err instanceof ApiClientError && err.status === 403) {
        setError('403 — Bạn không có quyền quản trị để truy cập danh sách đợt nhập.');
      } else {
        setError('Không thể kết nối máy chủ để tải danh sách đợt nhập.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [session, page, statusFilter]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  // Client-side filtering when search query is active
  const filteredBatches = useMemo(() => {
    if (!debouncedSearch) return batches;
    const lower = debouncedSearch.toLowerCase();
    return batches.filter(
      (b) =>
        b.batchId.toLowerCase().includes(lower) ||
        (b.topicId && b.topicId.toLowerCase().includes(lower)),
    );
  }, [batches, debouncedSearch]);

  const handleDirectLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupId.trim();
    if (!clean) return;
    router.push(`/admin/content/batches/${encodeURIComponent(clean)}`);
  };

  const handleCopyId = (idToCopy: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(idToCopy);
      setCopiedId(idToCopy);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const renderStatusBadge = (status: ImportBatchView['status']) => {
    switch (status) {
      case 'SUCCEEDED':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-xs font-semibold gap-1">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>Thành công (SUCCEEDED)</span>
          </Badge>
        );
      case 'PARTIAL_FAILED':
        return (
          <Badge className="bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 text-xs font-semibold gap-1">
            <AlertTriangle className="size-3.5" aria-hidden />
            <span>Thất bại một phần (PARTIAL_FAILED)</span>
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-xs font-semibold gap-1">
            <XCircle className="size-3.5" aria-hidden />
            <span>Thất bại (FAILED)</span>
          </Badge>
        );
      case 'RUNNING':
        return (
          <Badge className="bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-300 text-xs font-semibold gap-1 animate-pulse">
            <RefreshCw className="size-3.5 animate-spin" aria-hidden />
            <span>Đang thực thi (RUNNING)</span>
          </Badge>
        );
      case 'PREVIEW_READY':
        return (
          <Badge className="bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-300 text-xs font-semibold gap-1">
            <Clock className="size-3.5" aria-hidden />
            <span>Xem trước sẵn sàng (PREVIEW_READY)</span>
          </Badge>
        );
      case 'NEEDS_REVIEW':
      default:
        return (
          <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-xs font-semibold gap-1">
            <Clock className="size-3.5" aria-hidden />
            <span>Cần kiểm tra (NEEDS_REVIEW)</span>
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <PageHeading
          step="Content Studio"
          title="Theo dõi & Phục hồi Đợt nhập"
        >
          <p>
            Giám sát trạng thái đợt nhập nội dung, tra cứu chi tiết từng dòng,
            xử lý lỗi và phục hồi retry an toàn.
          </p>
        </PageHeading>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            className={`${secondaryButton} gap-2 shadow-xs`}
            onClick={() => void loadBatches()}
            disabled={isLoading}
          >
            <RefreshCw
              aria-hidden
              className={`size-4 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>Làm mới</span>
          </Button>
          <Link
            href="/admin/content/bulk-import"
            className={`${primaryButton} gap-2 shadow-xs`}
          >
            <UploadCloud aria-hidden className="size-4" />
            <span>Tạo đợt nhập mới</span>
          </Link>
        </div>
      </div>

      {/* Direct Batch ID Lookup Bar */}
      <Card className="rounded-2xl border border-border/70 bg-surface/90 p-4 shadow-xs">
        <form
          onSubmit={handleDirectLookup}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-text-muted shrink-0">
            <Layers className="size-4 text-primary" aria-hidden />
            <span>Tra cứu theo ID:</span>
          </div>
          <div className="relative flex-1">
            <Input
              type="text"
              placeholder="Dán mã đợt nhập (ví dụ: clx... hoặc uuid)..."
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              className="h-9 text-xs font-mono"
            />
          </div>
          <Button
            type="submit"
            disabled={!lookupId.trim()}
            className={`${primaryButton} h-9 text-xs px-4 shrink-0`}
          >
            <span>Mở đợt nhập</span>
            <ArrowRight className="size-3.5 ml-1" aria-hidden />
          </Button>
        </form>
      </Card>

      {/* Server Listing Status Notice */}
      {isServerListingAvailable === false && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-300 shadow-2xs">
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-700" aria-hidden />
          <div className="space-y-1">
            <p className="font-bold">
              Theo dõi đợt nhập qua danh sách gần đây & mã ID trực tiếp
            </p>
            <p className="text-text-muted leading-relaxed">
              Endpoint danh sách toàn bộ `/admin/content-imports` đang được máy chủ chuẩn bị.
              Hệ thống tự động đồng bộ trạng thái thực từ máy chủ cho các đợt nhập bạn vừa khởi tạo
              hoặc tra cứu theo Mã đợt nhập (Batch ID) ở trên.
            </p>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface/90 p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-text-muted"
            />
            <Input
              type="search"
              placeholder="Lọc theo mã đợt hoặc chủ đề..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs rounded-xl"
            />
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="batch-status-filter"
              className="text-xs text-text-muted font-medium shrink-0"
            >
              Trạng thái:
            </label>
            <NativeSelect
              id="batch-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 text-xs rounded-xl border-border/80"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="SUCCEEDED">Thành công (SUCCEEDED)</option>
              <option value="PARTIAL_FAILED">Thất bại một phần (PARTIAL_FAILED)</option>
              <option value="FAILED">Thất bại (FAILED)</option>
              <option value="RUNNING">Đang chạy (RUNNING)</option>
              <option value="PREVIEW_READY">Xem trước sẵn sàng (PREVIEW_READY)</option>
              <option value="NEEDS_REVIEW">Cần kiểm tra (NEEDS_REVIEW)</option>
            </NativeSelect>
          </div>
        </div>

        <div className="text-xs font-semibold text-text-muted">
          Tổng số: <strong className="text-foreground">{totalCount}</strong> đợt nhập
        </div>
      </Card>

      {/* Batch List State Handling */}
      {isLoading ? (
        <Loading>Đang tải danh sách đợt nhập từ máy chủ…</Loading>
      ) : error ? (
        <Card className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ShieldAlert className="size-6" aria-hidden />
          </span>
          <p className="text-sm font-semibold text-destructive">{error}</p>
          <Button
            type="button"
            variant="outline"
            className={secondaryButton}
            onClick={() => void loadBatches()}
          >
            Thử lại
          </Button>
        </Card>
      ) : filteredBatches.length === 0 ? (
        <EmptyState>
          <p className="font-bold text-foreground text-base">
            Chưa có đợt nhập nào
          </p>
          <p className="text-xs text-text-muted mt-1">
            {debouncedSearch || statusFilter !== 'ALL'
              ? 'Không tìm thấy đợt nhập nào phù hợp với bộ lọc hiện tại.'
              : 'Chưa có đợt nhập nội dung nào được tạo. Bạn có thể nhập tệp CSV/JSON từ Bulk Import Studio.'}
          </p>
          <div className="pt-3">
            <Link
              href="/admin/content/bulk-import"
              className={`${primaryButton} text-xs gap-1.5`}
            >
              <UploadCloud className="size-4" aria-hidden />
              <span>Tạo đợt nhập mới</span>
            </Link>
          </div>
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
            {filteredBatches.map((batch) => {
              const total = batch.counts.totalRows || 0;
              const committed =
                (batch.counts.COMMITTED_DRAFT ?? 0) + (batch.counts.REUSED ?? 0);
              const failed =
                (batch.counts.FAILED ?? 0) + (batch.counts.INVALID ?? 0);
              const skipped = batch.counts.SKIPPED ?? 0;
              const queued = batch.counts.QUEUED ?? 0;

              return (
                <Card
                  key={batch.batchId}
                  className="rounded-2xl border border-border/80 bg-surface/95 p-5 shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    {/* Header: Batch ID & Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-foreground truncate max-w-[180px] sm:max-w-xs">
                          {batch.batchId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyId(batch.batchId)}
                          className="text-text-muted hover:text-foreground p-1 rounded-md transition-colors"
                          title="Sao chép Batch ID"
                          aria-label="Sao chép Batch ID"
                        >
                          {copiedId === batch.batchId ? (
                            <Check className="size-3.5 text-success" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>
                      </div>
                      {renderStatusBadge(batch.status)}
                    </div>

                    {/* Metadata & Phase */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                      <span>
                        Giai đoạn:{' '}
                        <strong className="text-foreground">
                          {batch.phase === 'COMMIT' ? 'Cam kết DRAFT' : 'Xác thực'}
                        </strong>
                      </span>
                      <span>
                        Phiên bản: <strong className="text-foreground">r{batch.revision}</strong>
                      </span>
                      {batch.topicId && (
                        <span className="flex items-center gap-1">
                          <FolderOpen className="size-3 text-primary" aria-hidden />
                          <Link
                            href={`/admin/content/topics/${encodeURIComponent(batch.topicId)}`}
                            className="font-medium text-primary hover:underline truncate max-w-[140px]"
                          >
                            Chủ đề: {batch.topicId}
                          </Link>
                        </span>
                      )}
                    </div>

                    {/* Counts Summary Strip */}
                    <div className="grid grid-cols-4 gap-2 rounded-xl border border-border/60 bg-muted/30 p-2.5 text-center text-xs">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-text-muted">
                          Tổng số
                        </p>
                        <p className="font-bold text-foreground text-sm">{total}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-emerald-700">
                          Thành công
                        </p>
                        <p className="font-bold text-emerald-700 text-sm">{committed}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-destructive">
                          Thất bại
                        </p>
                        <p className="font-bold text-destructive text-sm">{failed}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-text-muted">
                          Bỏ qua
                        </p>
                        <p className="font-bold text-text-muted text-sm">
                          {skipped + queued}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Timestamp & Action */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3 text-xs text-text-muted">
                    <span>
                      {new Date(batch.createdAt).toLocaleString('vi-VN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>

                    <Link
                      href={`/admin/content/batches/${encodeURIComponent(batch.batchId)}`}
                      className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
                    >
                      <span>Chi tiết & Xử lý lỗi</span>
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="pt-4 flex justify-center">
              <Pagination
                page={page}
                totalPages={totalPages}
                total={totalCount}
                onPage={(p: number) => setPage(p)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

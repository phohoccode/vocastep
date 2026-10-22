'use client';

import { useCallback, useEffect, useState } from 'react';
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
  Sparkles,
  ImagePlay,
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
import type { BatchSummary, BatchType } from '@/lib/admin-types';

export function BatchDashboard() {
  const { session } = useAuth();
  const router = useRouter();

  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | BatchType>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Direct ID lookup state
  const [lookupId, setLookupId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Debounce search input (300ms)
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
      // Call authoritative server listing endpoint GET /api/v1/admin/batches
      const res = await session.authenticated((token) =>
        adminImportApi.batches(token, {
          page,
          limit: 20,
          type: typeFilter === 'ALL' ? undefined : typeFilter,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          search: debouncedSearch || undefined,
        }),
      );

      setBatches(res.data);
      setTotalPages(res.meta.totalPages || 1);
      setTotalCount(res.meta.total);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        if (err.status === 403) {
          setError(
            '403 — Bạn không có quyền quản trị để truy cập danh sách đợt xử lý.',
          );
        } else if (err.status === 401) {
          setError('401 — Phiên đăng nhập hết hạn hoặc không hợp lệ.');
        } else {
          setError(
            err.message || 'Lỗi máy chủ khi tải danh sách đợt xử lý hàng loạt.',
          );
        }
      } else {
        setError(
          'Không thể kết nối máy chủ để tải danh sách đợt xử lý hàng loạt.',
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [session, page, typeFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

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

  const renderTypeBadge = (type: BatchType) => {
    switch (type) {
      case 'IMPORT':
        return (
          <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold gap-1">
            <Layers className="size-3" aria-hidden />
            <span>NHẬP TỪ KHÓA (IMPORT)</span>
          </Badge>
        );
      case 'ENRICHMENT':
        return (
          <Badge className="bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-300 text-[10px] font-bold gap-1">
            <Sparkles className="size-3" aria-hidden />
            <span>LÀM GIÀU TỪ ĐIỂN</span>
          </Badge>
        );
      case 'MEDIA':
        return (
          <Badge className="bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-300 text-[10px] font-bold gap-1">
            <ImagePlay className="size-3" aria-hidden />
            <span>TÁC VỤ MEDIA</span>
          </Badge>
        );
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCEEDED':
      case 'ACCEPTED':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-xs font-semibold gap-1">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>Thành công ({status})</span>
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
      case 'REJECTED':
        return (
          <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-xs font-semibold gap-1">
            <XCircle className="size-3.5" aria-hidden />
            <span>Thất bại ({status})</span>
          </Badge>
        );
      case 'RUNNING':
      case 'FETCHING':
        return (
          <Badge className="bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-300 text-xs font-semibold gap-1 animate-pulse">
            <RefreshCw className="size-3.5 animate-spin" aria-hidden />
            <span>Đang thực thi ({status})</span>
          </Badge>
        );
      case 'PREVIEW_READY':
      case 'CANDIDATES_AVAILABLE':
        return (
          <Badge className="bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-300 text-xs font-semibold gap-1">
            <Clock className="size-3.5" aria-hidden />
            <span>Chờ duyệt / Sẵn sàng ({status})</span>
          </Badge>
        );
      case 'UNKNOWN':
        return (
          <Badge className="bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 text-xs font-semibold gap-1">
            <AlertTriangle className="size-3.5" aria-hidden />
            <span>Chưa rõ kết quả (UNKNOWN)</span>
          </Badge>
        );
      case 'NEEDS_REVIEW':
      case 'NO_MATCH':
      default:
        return (
          <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-xs font-semibold gap-1">
            <Clock className="size-3.5" aria-hidden />
            <span>Cần kiểm tra ({status})</span>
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
          title="Theo dõi & Phục hồi Đợt xử lý Hàng loạt"
        >
          <p>
            Giám sát trạng thái thực tế từ máy chủ cho các đợt nhập nội dung,
            làm giàu từ điển và tác vụ sinh media.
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

      {/* Filter Toolbar */}
      <Card className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-border/70 bg-surface/90 p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-text-muted"
            />
            <Input
              type="search"
              placeholder="Tìm theo ID, nguồn, chủ đề..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs rounded-xl"
            />
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="batch-type-filter"
              className="text-xs text-text-muted font-medium shrink-0"
            >
              Loại:
            </label>
            <NativeSelect
              id="batch-type-filter"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'ALL' | BatchType);
                setPage(1);
              }}
              className="h-8 text-xs rounded-xl border-border/80"
            >
              <option value="ALL">Tất cả loại (ALL)</option>
              <option value="IMPORT">Nhập nội dung (IMPORT)</option>
              <option value="ENRICHMENT">Làm giàu từ điển (ENRICHMENT)</option>
              <option value="MEDIA">Tác vụ Media (MEDIA)</option>
            </NativeSelect>
          </div>

          {/* Status Filter */}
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
              <option value="PARTIAL_FAILED">
                Thất bại một phần (PARTIAL_FAILED)
              </option>
              <option value="FAILED">Thất bại (FAILED)</option>
              <option value="RUNNING">Đang chạy (RUNNING)</option>
              <option value="PREVIEW_READY">
                Xem trước sẵn sàng (PREVIEW_READY)
              </option>
              <option value="NEEDS_REVIEW">Cần kiểm tra (NEEDS_REVIEW)</option>
              <option value="CANDIDATES_AVAILABLE">
                Đề xuất chờ duyệt (CANDIDATES_AVAILABLE)
              </option>
              <option value="ACCEPTED">Đã chấp thuận (ACCEPTED)</option>
              <option value="REJECTED">Đã từ chối (REJECTED)</option>
              <option value="UNKNOWN">Chưa xác định (UNKNOWN)</option>
            </NativeSelect>
          </div>
        </div>

        <div className="text-xs font-semibold text-text-muted shrink-0">
          Tổng số trên máy chủ: <strong className="text-foreground">{totalCount}</strong> đợt
        </div>
      </Card>

      {/* Batch List State Handling */}
      {isLoading ? (
        <Loading>Đang tải danh sách đợt xử lý từ máy chủ…</Loading>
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
      ) : batches.length === 0 ? (
        <EmptyState>
          <p className="font-bold text-foreground text-base">
            Chưa có đợt xử lý nào
          </p>
          <p className="text-xs text-text-muted mt-1">
            {debouncedSearch || statusFilter !== 'ALL' || typeFilter !== 'ALL'
              ? 'Không tìm thấy đợt xử lý nào phù hợp với bộ lọc hiện tại trên máy chủ.'
              : 'Chưa có đợt xử lý nào được lưu trong cơ sở dữ liệu. Bạn có thể khởi tạo từ Bulk Import Studio.'}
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
            {batches.map((batch) => {
              const { counts } = batch;

              return (
                <Card
                  key={batch.id}
                  className="rounded-2xl border border-border/80 bg-surface/95 p-5 shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    {/* Header: Type, Batch ID & Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {renderTypeBadge(batch.type)}
                        <span className="font-mono text-xs font-bold text-foreground truncate max-w-[150px] sm:max-w-xs">
                          {batch.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyId(batch.id)}
                          className="text-text-muted hover:text-foreground p-1 rounded-md transition-colors"
                          title="Sao chép ID"
                          aria-label="Sao chép ID"
                        >
                          {copiedId === batch.id ? (
                            <Check className="size-3.5 text-success" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>
                      </div>
                      {renderStatusBadge(batch.status)}
                    </div>

                    {/* Metadata & Details */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                      <span>
                        Nguồn: <strong className="text-foreground">{batch.source}</strong>
                      </span>
                      {batch.revision !== null && (
                        <span>
                          Phiên bản: <strong className="text-foreground">r{batch.revision}</strong>
                        </span>
                      )}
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
                      {batch.entryId && (
                        <span>
                          Entry: <strong className="font-mono">{batch.entryId}</strong>
                        </span>
                      )}
                    </div>

                    {/* Counts Summary Strip */}
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 rounded-xl border border-border/60 bg-muted/30 p-2.5 text-center text-xs">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-text-muted">
                          Tổng số
                        </p>
                        <p className="font-bold text-foreground text-sm">
                          {counts.total}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-emerald-700">
                          Thành công
                        </p>
                        <p className="font-bold text-emerald-700 text-sm">
                          {counts.succeeded}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-destructive">
                          Thất bại
                        </p>
                        <p className="font-bold text-destructive text-sm">
                          {counts.failed}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-text-muted">
                          Bỏ qua
                        </p>
                        <p className="font-bold text-text-muted text-sm">
                          {counts.skipped}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <p className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-300">
                          Thử lại
                        </p>
                        <p className="font-bold text-amber-800 dark:text-amber-300 text-sm">
                          {counts.retryable}
                        </p>
                      </div>
                    </div>

                    {/* Overlapping warnings indicator */}
                    {counts.warnings > 0 && (
                      <p className="text-[11px] text-amber-900 dark:text-amber-300 flex items-center gap-1">
                        <AlertTriangle className="size-3 text-amber-700" />
                        <span>
                          Có <strong>{counts.warnings} dòng</strong> chứa cảnh báo (lưu ý: cảnh báo chồng lấn, không cộng vào tổng số).
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Card Footer: Timestamp & Action */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3 text-xs text-text-muted">
                    <span>
                      {new Date(batch.createdAt).toLocaleString('vi-VN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>

                    {batch.type === 'IMPORT' ? (
                      <Link
                        href={`/admin/content/batches/${encodeURIComponent(batch.id)}`}
                        className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
                      >
                        <span>Chi tiết & Sửa lỗi từng dòng</span>
                        <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    ) : batch.type === 'ENRICHMENT' ? (
                      <Link
                        href="/admin/content/review"
                        className="inline-flex items-center gap-1.5 font-bold text-purple-700 dark:text-purple-300 hover:underline"
                      >
                        <span>Xem trong Hàng đợi duyệt</span>
                        <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    ) : (
                      <Link
                        href="/admin/content/review"
                        className="inline-flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300 hover:underline"
                      >
                        <span>Xem trong Kiểm duyệt Media</span>
                        <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    )}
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

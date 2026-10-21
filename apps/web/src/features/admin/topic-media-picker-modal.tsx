'use client';

import { useCallback, useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  Check,
  ImageIcon,
  Loader2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { uploadApi } from '@/lib/media-upload';
import { useResource } from '@/lib/use-resource';
import type { AdminMedia } from '@/lib/admin-types';
import { safeMediaUrl } from './admin-controls';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';

interface TopicMediaPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMedia: (media: AdminMedia) => Promise<void>;
  currentMediaId?: string | null;
  onOpenUpload?: () => void;
}

export function TopicMediaPickerModal({
  open,
  onOpenChange,
  onSelectMedia,
  currentMediaId,
  onOpenUpload,
}: TopicMediaPickerModalProps) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'APPROVED' | ''>('APPROVED');
  const [page, setPage] = useState(1);
  const [selectingId, setSelectingId] = useState<string | null>(null);

  const loadMedia = useCallback(async () => {
    if (!open) return null;
    return session.authenticated((token) =>
      adminApi.media(token, {
        type: 'IMAGE',
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page,
        limit: 12,
      }),
    );
  }, [open, session, statusFilter, search, page]);

  const {
    data: mediaPage,
    loading,
    error,
    retry,
  } = useResource(
    loadMedia,
    `media-picker:${open}:${statusFilter}:${search}:${page}`,
  );

  const handleFilterChange = (newStatus: 'APPROVED' | '') => {
    setStatusFilter(newStatus);
    setPage(1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    retry();
  };

  const handleSelect = async (media: AdminMedia) => {
    setSelectingId(media.id);
    try {
      await onSelectMedia(media);
      onOpenChange(false);
    } catch {
      // Caller handles error notification
    } finally {
      setSelectingId(null);
    }
  };

  const errorMessage =
    error instanceof Error
      ? error.message
      : error
        ? 'Không thể tải danh sách media.'
        : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-2xl border-border/80 bg-surface p-6 sm:p-7 shadow-card"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
        }}
      >
        <DialogHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ImageIcon className="size-4" aria-hidden />
            </span>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                Chọn ảnh bìa từ thư viện
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted mt-0.5">
                Chọn ảnh đã duyệt (APPROVED) để sẵn sàng xuất bản chủ đề.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Filter & Search Bar */}

        <form
          onSubmit={handleSearchSubmit}
          className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4"
        >
          {/* Search: Full width */}
          <div className="space-y-1.5">
            <Label
              htmlFor="media-picker-search"
              className="text-xs font-semibold text-foreground"
            >
              Tìm theo mô tả / nguồn
            </Label>

            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                id="media-picker-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nhập từ khóa tìm ảnh..."
                className={`${inputClass} h-10 pl-9 text-xs`}
              />
            </div>
          </div>

          {/* Filter + Search Button */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label
                htmlFor="media-picker-status"
                className="text-xs font-semibold text-foreground"
              >
                Trạng thái duyệt
              </Label>

              <NativeSelect
                id="media-picker-status"
                value={statusFilter}
                onChange={(e) =>
                  handleFilterChange(e.target.value as 'APPROVED' | '')
                }
                className={`${inputClass} h-10 w-full min-w-0 text-xs`}
              >
                <option value="APPROVED">
                  Đã duyệt (APPROVED) — Khuyến nghị
                </option>
                <option value="">Tất cả trạng thái (gồm DRAFT)</option>
              </NativeSelect>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className={`${secondaryButton} h-10 shrink-0 gap-1.5 px-4 text-xs`}
            >
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Search className="size-3.5" />
              )}
              <span>Tìm kiếm</span>
            </Button>
          </div>

          {/* Upload action */}
          {onOpenUpload && (
            <div className="flex justify-end border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="outline"
                className="h-9 gap-1.5 border-dashed text-xs"
                onClick={() => {
                  onOpenChange(false);
                  onOpenUpload();
                }}
              >
                <Plus className="size-3.5" />
                <span>Tải ảnh mới lên</span>
              </Button>
            </div>
          )}
        </form>

        {/* Notice for DRAFT images filter */}
        {statusFilter === '' && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/50 bg-amber-500/10 p-3 text-xs text-amber-800">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-amber-600"
              aria-hidden
            />
            <p>
              Ảnh ở trạng thái <strong>DRAFT</strong> có thể liên kết vào chủ đề
              bản nháp, nhưng chủ đề sẽ không thể xuất bản cho đến khi ảnh được
              Quản trị viên duyệt (APPROVED).
            </p>
          </div>
        )}

        {/* Content Area */}
        {loading && !mediaPage ? (
          <div className="grid grid-cols-2 gap-4 py-12 sm:grid-cols-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="aspect-video animate-pulse rounded-xl border border-border/40 bg-muted/40"
              />
            ))}
          </div>
        ) : errorMessage ? (
          <div className="rounded-xl border border-error/30 bg-error/10 p-4 text-center text-xs text-error">
            {errorMessage}
            <div className="mt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => retry()}
              >
                Thử lại
              </Button>
            </div>
          </div>
        ) : mediaPage && mediaPage.data.length === 0 ? (
          <div className="space-y-3 rounded-2xl border border-dashed border-border/80 p-8 text-center">
            <ImageIcon className="mx-auto size-8 text-text-muted" aria-hidden />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Không tìm thấy ảnh phù hợp
              </p>
              <p className="text-xs text-text-muted">
                {statusFilter === 'APPROVED'
                  ? 'Chưa có ảnh nào được duyệt phù hợp với từ khóa.'
                  : 'Chưa có ảnh nào trong thư viện.'}
              </p>
            </div>
            {onOpenUpload && (
              <Button
                type="button"
                className={`${primaryButton} text-xs mx-auto`}
                onClick={() => {
                  onOpenChange(false);
                  onOpenUpload();
                }}
              >
                Tải ảnh mới lên ngay
              </Button>
            )}
          </div>
        ) : (
          mediaPage && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5">
                {mediaPage.data.map((media) => {
                  const isCurrent = media.id === currentMediaId;
                  const isSelecting = selectingId === media.id;
                  const isApproved = media.status === 'APPROVED';

                  return (
                    <div
                      key={media.id}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border transition-all ${
                        isCurrent
                          ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                          : 'border-border/70 bg-surface hover:border-primary/50 hover:shadow-xs'
                      }`}
                    >
                      {/* Image Thumbnail Preview */}
                      <div className="relative aspect-video w-full overflow-hidden bg-muted/30">
                        <MediaThumbnail media={media} />
                        {isCurrent && (
                          <div className="absolute right-2 top-2 rounded-full bg-primary p-1 text-primary-foreground shadow-xs">
                            <Check className="size-3" aria-hidden />
                          </div>
                        )}
                        <div className="absolute left-2 top-2">
                          <Badge
                            variant="secondary"
                            className={`px-1.5 py-0.5 text-[10px] font-semibold ${
                              isApproved
                                ? 'border-emerald-300 bg-emerald-500/15 text-emerald-800'
                                : 'border-amber-300 bg-amber-500/15 text-amber-800'
                            }`}
                          >
                            {isApproved ? 'Đã duyệt' : 'DRAFT'}
                          </Badge>
                        </div>
                      </div>

                      {/* Info & Metadata */}
                      <div className="flex flex-1 flex-col justify-between p-2.5 space-y-2">
                        <div className="space-y-1">
                          <p className="line-clamp-2 text-xs font-medium text-foreground leading-snug">
                            {media.altText || 'Không có mô tả (alt text)'}
                          </p>
                          <p className="truncate text-[10px] text-text-muted">
                            Nguồn: {media.source || 'Không rõ'} ·{' '}
                            {media.license || '—'}
                          </p>
                        </div>

                        {/* Select Button */}
                        <Button
                          type="button"
                          size="sm"
                          disabled={isCurrent || isSelecting || loading}
                          onClick={() => void handleSelect(media)}
                          className={`w-full text-xs font-semibold ${
                            isCurrent
                              ? 'bg-muted text-text-muted hover:bg-muted cursor-default'
                              : primaryButton
                          }`}
                        >
                          {isSelecting ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : isCurrent ? (
                            'Đang là ảnh bìa'
                          ) : (
                            'Chọn ảnh này'
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {mediaPage.meta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border/40 pt-3 text-xs text-text-muted">
                  <span>
                    Trang {mediaPage.meta.page} / {mediaPage.meta.totalPages} (
                    {mediaPage.meta.total} ảnh)
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="text-xs h-7 px-2.5"
                    >
                      Trang trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= mediaPage.meta.totalPages || loading}
                      onClick={() => setPage((p) => p + 1)}
                      className="text-xs h-7 px-2.5"
                    >
                      Trang sau
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

function MediaThumbnail({ media }: { media: AdminMedia }) {
  const { session } = useAuth();
  const directUrl = safeMediaUrl(media.publicUrl);
  const [privateUrl, setPrivateUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (directUrl || !media.storageProvider) return;
    let active = true;
    session
      .authenticated((token) => uploadApi.preview(token, media.id))
      .then((res) => {
        if (active && res.data.url) setPrivateUrl(res.data.url);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [directUrl, media.id, media.storageProvider, session]);

  const url = directUrl ?? privateUrl;

  if (url && !loadError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={media.altText ?? ''}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setLoadError(true)}
        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-text-muted">
      <ImageIcon className="size-5 opacity-40" aria-hidden />
      <span className="text-[10px] font-mono opacity-60">ID: {media.id}</span>
    </div>
  );
}

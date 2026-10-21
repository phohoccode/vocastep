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
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  Check,
  ImageIcon,
  Volume2,
  Loader2,
  AlertTriangle,
  UploadCloud,
  Library,
  Copy,
  Info,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { uploadApi } from '@/lib/media-upload';
import { useResource } from '@/lib/use-resource';
import type { AdminMedia } from '@/lib/admin-types';
import { safeMediaUrl } from './admin-controls';
import { inputClass, primaryButton } from '@/components/ui';
import { MediaUpload } from './media-upload';
import { AdminAudioPlayer } from './admin-audio-player';

export interface AdminMediaPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'audio' | 'image';
  currentMediaId?: string | null;
  onSelectMedia: (media: AdminMedia) => void | Promise<void>;
  title?: string;
  description?: string;
  selectButtonLabel?: string;
  contextHint?: string;
}

export function AdminMediaPickerModal({
  open,
  onOpenChange,
  mode,
  currentMediaId,
  onSelectMedia,
  title,
  description,
  selectButtonLabel,
  contextHint,
}: AdminMediaPickerModalProps) {
  const { session } = useAuth();
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'APPROVED' | 'DRAFT' | ''>('APPROVED');
  const [page, setPage] = useState(1);
  const [highlightedMedia, setHighlightedMedia] = useState<AdminMedia | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Debounce search input
  useEffect(() => {
    if (search === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const mediaType = mode === 'audio' ? 'AUDIO' : 'IMAGE';

  const loadMedia = useCallback(async () => {
    if (!open) return null;
    return session.authenticated((token) =>
      adminApi.media(token, {
        type: mediaType,
        status: statusFilter || undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit: 12,
      }),
    );
  }, [open, session, mediaType, statusFilter, debouncedSearch, page]);

  const {
    data: mediaPage,
    loading,
    error,
    retry,
  } = useResource(
    loadMedia,
    `admin-media-picker:${open}:${mediaType}:${statusFilter}:${debouncedSearch}:${page}`,
  );

  // Derive active selection: explicitly chosen highlight or currentMediaId from loaded data
  const activeMedia =
    highlightedMedia ??
    (currentMediaId && mediaPage?.data
      ? mediaPage.data.find((m) => m.id === currentMediaId) ?? null
      : null);

  const handleSelectConfirm = async (media: AdminMedia) => {
    setConfirming(true);
    try {
      await onSelectMedia(media);
      onOpenChange(false);
    } catch {
      // Caller handles notifications
    } finally {
      setConfirming(false);
    }
  };

  const handleCopyId = (id: string) => {
    void navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleUploadSuccess = (newMedia: AdminMedia) => {
    setHighlightedMedia(newMedia);
    setSearch('');
    setDebouncedSearch('');
    if (newMedia.status === 'DRAFT') {
      setStatusFilter('DRAFT');
    }
    setPage(1);
    setTab('library');
    retry();
  };

  const handleModalOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && uploadBusy) {
      return;
    }
    if (nextOpen) {
      setTab('library');
      setConfirming(false);
    }
    onOpenChange(nextOpen);
  };

  const defaultTitle =
    mode === 'audio' ? 'Chọn audio phát âm' : 'Chọn hình minh họa nghĩa';
  const defaultDesc =
    mode === 'audio'
      ? 'Chọn tệp âm thanh phát âm chuẩn từ thư viện hoặc tải lên tệp mới (MP3, WAV, OGG).'
      : 'Chọn hình ảnh phù hợp với nét nghĩa cụ thể hoặc tải ảnh mới lên.';

  const defaultSelectLabel =
    selectButtonLabel ||
    (mode === 'audio'
      ? 'Gắn audio vào từ'
      : 'Gắn ảnh vào nghĩa');

  const errorMessage =
    error instanceof Error
      ? error.message
      : error
        ? 'Không thể tải danh sách media từ máy chủ.'
        : null;

  return (
    <Dialog open={open} onOpenChange={handleModalOpenChange}>
      <DialogContent
        className="max-h-[92vh] max-w-4xl overflow-y-auto rounded-2xl border-border/80 bg-surface p-6 sm:p-7 shadow-card"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
        }}
      >
        {/* Header */}
        <DialogHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              {mode === 'audio' ? (
                <Volume2 className="size-5" aria-hidden />
              ) : (
                <ImageIcon className="size-5" aria-hidden />
              )}
            </span>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                {title || defaultTitle}
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted mt-0.5">
                {description || defaultDesc}
              </DialogDescription>
            </div>
          </div>

          {contextHint && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-primary">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>{contextHint}</p>
            </div>
          )}
        </DialogHeader>

        {/* Tab Switcher: Thư viện vs Tải tệp mới */}
        <div className="flex items-center gap-2 border-b border-border/50 pb-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploadBusy}
            onClick={() => setTab('library')}
            className={`gap-1.5 text-xs font-semibold rounded-lg ${
              tab === 'library'
                ? 'bg-primary/10 text-primary'
                : 'text-text-muted hover:text-foreground'
            }`}
          >
            <Library className="size-3.5" />
            <span>Thư viện media</span>
            {mediaPage && (
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {mediaPage.meta.total}
              </Badge>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploadBusy}
            onClick={() => setTab('upload')}
            className={`gap-1.5 text-xs font-semibold rounded-lg ${
              tab === 'upload'
                ? 'bg-primary/10 text-primary'
                : 'text-text-muted hover:text-foreground'
            }`}
          >
            <UploadCloud className="size-3.5" />
            <span>Tải tệp mới lên</span>
          </Button>
        </div>

        {tab === 'upload' ? (
          /* Upload View */
          <div className="py-2">
            <MediaUpload
              restrictType={mediaType}
              autoOpen
              onBusyChange={setUploadBusy}
              title={
                mode === 'audio'
                  ? 'Tải tệp âm thanh phát âm mới'
                  : 'Tải hình ảnh minh họa mới'
              }
              description={
                mode === 'audio'
                  ? 'Tệp tải lên sẽ ở trạng thái DRAFT và sẵn sàng để gắn vào từ vựng.'
                  : 'Tệp tải lên sẽ ở trạng thái DRAFT và sẵn sàng để gắn vào nét nghĩa.'
              }
              onSuccess={handleUploadSuccess}
            />
          </div>
        ) : (
          /* Library View */
          <div className="space-y-4">
            {/* Search & Status Filters */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                  aria-hidden
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    mode === 'audio'
                      ? 'Tìm audio theo mô tả, nguồn, giọng đọc...'
                      : 'Tìm ảnh theo mô tả, từ khóa, nguồn...'
                  }
                  className={`${inputClass} h-9 pl-9 text-xs`}
                />
              </div>

              <div className="flex items-center gap-2">
                <NativeSelect
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'APPROVED' | 'DRAFT' | '');
                    setPage(1);
                  }}
                  className={`${inputClass} h-9 text-xs min-w-44`}
                >
                  <option value="APPROVED">Đã duyệt (APPROVED) — Khuyến nghị</option>
                  <option value="DRAFT">Bản nháp (DRAFT) — Chưa duyệt</option>
                  <option value="">Tất cả trạng thái</option>
                </NativeSelect>
              </div>
            </div>

            {/* Advisory when viewing DRAFT items */}
            {statusFilter !== 'APPROVED' && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/50 bg-amber-500/10 p-2.5 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <p>
                  Media ở trạng thái <strong>DRAFT</strong> có thể liên kết vào bản nháp để chuẩn bị nội dung, nhưng chỉ có thể xuất bản chủ đề khi media đã được Quản trị viên duyệt (APPROVED).
                </p>
              </div>
            )}

            {/* List / Grid Area */}
            {loading && !mediaPage ? (
              <div className="grid grid-cols-2 gap-3 py-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-video animate-pulse rounded-xl border border-border/40 bg-muted/40"
                  />
                ))}
              </div>
            ) : errorMessage ? (
              <div className="rounded-xl border border-error/30 bg-error/10 p-5 text-center text-xs text-error space-y-2">
                <p>{errorMessage}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => retry()}
                  className="text-xs"
                >
                  Thử lại
                </Button>
              </div>
            ) : mediaPage && mediaPage.data.length === 0 ? (
              <div className="space-y-3 rounded-2xl border border-dashed border-border/80 p-8 text-center">
                {mode === 'audio' ? (
                  <Volume2 className="mx-auto size-8 text-text-muted" aria-hidden />
                ) : (
                  <ImageIcon className="mx-auto size-8 text-text-muted" aria-hidden />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    Không tìm thấy {mode === 'audio' ? 'audio' : 'hình ảnh'} phù hợp
                  </p>
                  <p className="text-xs text-text-muted">
                    {statusFilter === 'APPROVED'
                      ? 'Chưa có tệp nào đã duyệt phù hợp với từ khóa.'
                      : 'Chưa có tệp nào trong thư viện.'}
                  </p>
                  {highlightedMedia && (
                    <p className="text-xs font-medium text-primary pt-1">
                      (Bạn có 1 tệp vừa tải lên đang được chọn bên dưới: <strong>{highlightedMedia.altText || highlightedMedia.id}</strong>)
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  className={`${primaryButton} text-xs mx-auto`}
                  onClick={() => setTab('upload')}
                >
                  Tải tệp mới lên ngay
                </Button>
              </div>
            ) : (
              mediaPage && (
                <div className="space-y-4">
                  {/* Grid of items */}
                  {mode === 'image' ? (
                    /* Image Grid */
                    <div className="grid grid-cols-2 gap-3">
                      {mediaPage.data.map((item) => {
                        const isCurrent = item.id === currentMediaId;
                        const isHighlighted = activeMedia?.id === item.id;
                        const isApproved = item.status === 'APPROVED';

                        return (
                          <div
                            key={item.id}
                            onClick={() => setHighlightedMedia(item)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setHighlightedMedia(item);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                            aria-label={`Chọn ảnh ${item.altText || item.id}`}
                            className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border text-left transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-primary ${
                              isHighlighted
                                ? 'border-primary bg-primary/5 ring-2 ring-primary/40 shadow-sm'
                                : isCurrent
                                  ? 'border-primary/60 bg-muted/20'
                                  : 'border-border/70 bg-surface hover:border-primary/50 hover:shadow-xs'
                            }`}
                          >
                            <div className="relative aspect-video w-full overflow-hidden bg-muted/30">
                              <MediaImageThumb media={item} />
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
                              {isCurrent && (
                                <div className="absolute right-2 top-2 rounded-full bg-primary p-1 text-primary-foreground shadow-xs">
                                  <Check className="size-3" aria-hidden />
                                </div>
                              )}
                            </div>

                            <div className="p-2 space-y-1">
                              <p className="line-clamp-2 text-xs font-medium text-foreground leading-snug">
                                {item.altText || 'Không có mô tả'}
                              </p>
                              <p className="truncate text-[10px] text-text-muted">
                                {item.source || 'Không rõ nguồn'}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Audio List */
                    <div className="space-y-2">
                      {mediaPage.data.map((item) => {
                        const isCurrent = item.id === currentMediaId;
                        const isHighlighted = activeMedia?.id === item.id;
                        const isApproved = item.status === 'APPROVED';

                        return (
                          <div
                            key={item.id}
                            onClick={() => setHighlightedMedia(item)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setHighlightedMedia(item);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                            aria-label={`Chọn audio ${item.altText || item.id}`}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-primary ${
                              isHighlighted
                                ? 'border-primary bg-primary/5 ring-2 ring-primary/40 shadow-sm'
                                : isCurrent
                                  ? 'border-primary/60 bg-muted/20'
                                  : 'border-border/70 bg-surface hover:border-primary/50 hover:shadow-xs'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Volume2 className="size-4" aria-hidden />
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <p className="truncate text-xs font-semibold text-foreground">
                                    {item.altText || `Audio ${item.id}`}
                                  </p>
                                  <Badge
                                    variant="secondary"
                                    className={`px-1.5 py-0 text-[10px] font-medium ${
                                      isApproved
                                        ? 'border-emerald-300 bg-emerald-500/15 text-emerald-800'
                                        : 'border-amber-300 bg-amber-500/15 text-amber-800'
                                    }`}
                                  >
                                    {isApproved ? 'Đã duyệt' : 'DRAFT'}
                                  </Badge>
                                  {isCurrent && (
                                    <Badge variant="outline" className="text-[10px] text-primary">
                                      Đang liên kết
                                    </Badge>
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-text-muted">
                                  {[
                                    item.locale,
                                    item.accent,
                                    item.source ? `Nguồn: ${item.source}` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                            </div>

                            {/* Inline Audio Player for auditioning */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0"
                            >
                              <AdminAudioPlayer
                                media={item}
                                compact
                                label={item.altText || item.id}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Pagination Controls */}
                  {mediaPage.meta.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-border/40 pt-3 text-xs text-text-muted">
                      <span>
                        Trang {mediaPage.meta.page} / {mediaPage.meta.totalPages} (
                        {mediaPage.meta.total} tệp)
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

            {/* Selected Item Preview & Confirmation Footer */}
            {activeMedia && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3 mt-4">
                <div className="flex flex-col sm:items-end justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-foreground">
                        Đang chọn:
                      </span>
                      <span className="truncate text-xs font-medium text-foreground">
                        {activeMedia.altText || `Media ${activeMedia.id}`}
                      </span>
                      <Badge
                        variant="secondary"
                        className={`text-[10px] ${
                          activeMedia.status === 'APPROVED'
                            ? 'bg-emerald-500/15 text-emerald-800'
                            : 'bg-amber-500/15 text-amber-800'
                        }`}
                      >
                        {activeMedia.status === 'APPROVED' ? 'Đã duyệt' : 'DRAFT'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                      <span className="font-mono">ID: {activeMedia.id}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyId(activeMedia.id)}
                        className="h-5 px-1.5 text-[10px] gap-1 text-text-muted hover:text-foreground"
                      >
                        <Copy className="size-2.5" />
                        <span>{copiedId ? 'Đã sao chép' : 'Sao chép ID'}</span>
                      </Button>
                      {activeMedia.source && (
                        <span>· Nguồn: {activeMedia.source}</span>
                      )}
                      {activeMedia.license && (
                        <span>· Giấy phép: {activeMedia.license}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      disabled={confirming}
                      onClick={() => void handleSelectConfirm(activeMedia)}
                      className={`${primaryButton} text-xs h-9 px-4 font-semibold shadow-xs`}
                    >
                      {confirming ? (
                        <Loader2 className="size-3.5 animate-spin mr-1.5" />
                      ) : (
                        <Check className="size-3.5 mr-1.5" />
                      )}
                      <span>{defaultSelectLabel}</span>
                    </Button>
                  </div>
                </div>

                {/* DRAFT Warning Note */}
                {activeMedia.status === 'DRAFT' && (
                  <p className="text-[11px] text-amber-800 leading-relaxed bg-amber-500/10 p-2 rounded-lg border border-amber-300/40">
                    * Lưu ý: Tệp ở trạng thái <strong>DRAFT</strong> sẽ được gắn vào bản nháp. Để xuất bản chủ đề có nội dung này, bạn cần duyệt (APPROVED) tệp trong mục Quản lý Media.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MediaImageThumb({ media }: { media: AdminMedia }) {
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

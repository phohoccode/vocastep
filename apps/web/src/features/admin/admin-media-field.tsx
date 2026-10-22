'use client';

import { useEffect, useState } from 'react';
import {
  Volume2,
  ImageIcon,
  Library,
  Link2Off,
  Maximize2,
  Copy,
  Check,
  AlertTriangle,
  Info,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useAuth } from '@/components/auth-provider';
import { uploadApi } from '@/lib/media-upload';
import { adminApi } from '@/lib/admin-api';
import type { AdminMedia } from '@/lib/admin-types';
import { safeMediaUrl } from './admin-controls';
import { primaryButton, secondaryButton } from '@/components/ui';
import {
  AdminMediaPickerModal,
  type MediaPickerContext,
} from './admin-media-picker-modal';
import { AdminAudioPlayer } from './admin-audio-player';

export interface AdminMediaFieldProps {
  name: string;
  label: string;
  mode: 'audio' | 'image';
  value: string | null;
  media: AdminMedia | null;
  onChange: (mediaId: string | null, media: AdminMedia | null) => void;
  disabled?: boolean;
  title?: string;
  pickerTitle?: string;
  description?: string;
  contextHint?: string;
  helperText?: string;
  error?: string;
  mediaContext?: MediaPickerContext;
}

export function AdminMediaField({
  name,
  label,
  mode,
  value,
  media,
  onChange,
  disabled = false,
  title,
  pickerTitle,
  description,
  contextHint,
  helperText,
  error,
  mediaContext,
}: AdminMediaFieldProps) {
  const { session } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<
    'library' | 'discovery' | 'tts' | 'upload'
  >('library');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [unlinkConfirmOpen, setUnlinkConfirmOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // If we have value (ID) but no media object, try fetching media asset metadata
  const [fetchedMedia, setFetchedMedia] = useState<AdminMedia | null>(null);

  useEffect(() => {
    if (!media && value && !fetchedMedia) {
      let active = true;
      session
        .authenticated((token) =>
          adminApi.media(token, {
            search: value,
            type: mode === 'audio' ? 'AUDIO' : 'IMAGE',
            limit: 5,
          }),
        )
        .then((res) => {
          if (!active) return;
          const found = res.data.find((m) => m.id === value);
          if (found) setFetchedMedia(found);
        })
        .catch(() => {
          // Non-blocking fallback
        });
      return () => {
        active = false;
      };
    }
  }, [value, media, fetchedMedia, mode, session]);

  const resolvedMedia = media ?? fetchedMedia;
  const hasMedia = !!value;
  const isDraft = resolvedMedia?.status === 'DRAFT';
  const isApproved = resolvedMedia?.status === 'APPROVED';

  const handleCopyId = () => {
    if (!value) return;
    void navigator.clipboard.writeText(value);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleSelectFromPicker = (selected: AdminMedia) => {
    setFetchedMedia(selected);
    onChange(selected.id, selected);
    setPickerOpen(false);
  };

  const handleUnlink = () => {
    setFetchedMedia(null);
    onChange(null, null);
    setUnlinkConfirmOpen(false);
  };

  const defaultTitle =
    title || (mode === 'audio' ? 'Phát âm (Audio)' : 'Hình ảnh minh họa');
  const defaultDesc =
    description ||
    (mode === 'audio'
      ? 'Âm thanh phát âm chuẩn bản ngữ cho từ hoặc cụm từ này.'
      : 'Hình ảnh cần mô tả phù hợp nét nghĩa cụ thể, không đơn thuần khớp headword.');

  return (
    <div className="space-y-2">
      {/* Label and Helper Text */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={`media-field-${name}`}
          className="block text-sm font-semibold text-foreground"
        >
          {label}
        </label>
        {hasMedia && resolvedMedia && (
          <Badge
            variant="secondary"
            className={`text-[10px] font-semibold ${
              isApproved
                ? 'border-emerald-300 bg-emerald-500/15 text-emerald-800'
                : 'border-amber-300 bg-amber-500/15 text-amber-800'
            }`}
          >
            {isApproved ? 'Đã duyệt (APPROVED)' : 'DRAFT / Chờ duyệt'}
          </Badge>
        )}
      </div>

      {contextHint && (
        <div className="flex items-start gap-1.5 rounded-lg border border-primary/20 bg-primary/5 p-2 text-xs text-primary">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <p>{contextHint}</p>
        </div>
      )}

      {/* Main Container */}
      {!hasMedia ? (
        /* Empty State */
        <div
          id={`media-field-${name}`}
          className="space-y-3 rounded-2xl border border-dashed border-border/80 bg-muted/10 p-5 sm:p-6 text-center transition-all hover:bg-muted/15"
        >
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {mode === 'audio' ? (
              <Volume2 className="size-5" aria-hidden />
            ) : (
              <ImageIcon className="size-5" aria-hidden />
            )}
          </div>

          <div className="mx-auto max-w-sm space-y-1">
            <h4 className="text-sm font-bold text-foreground">{defaultTitle}</h4>
            <p className="text-xs text-text-muted leading-relaxed">
              {defaultDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button
              type="button"
              disabled={disabled}
              onClick={() => {
                setPickerTab('library');
                setPickerOpen(true);
              }}
              className={`${secondaryButton} text-xs h-8 px-3 gap-1.5`}
            >
              <Library className="size-3.5" aria-hidden />
              <span>
                {mode === 'audio'
                  ? 'Chọn audio từ thư viện'
                  : 'Chọn ảnh từ thư viện'}
              </span>
            </Button>

            {mode === 'image' ? (
              <Button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setPickerTab('discovery');
                  setPickerOpen(true);
                }}
                className={`${primaryButton} text-xs h-8 px-3.5 gap-1.5`}
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>Tìm ảnh minh họa</span>
              </Button>
            ) : (
              <Button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setPickerTab('tts');
                  setPickerOpen(true);
                }}
                className={`${primaryButton} text-xs h-8 px-3.5 gap-1.5`}
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>Tạo phát âm TTS</span>
              </Button>
            )}

            <Button
              type="button"
              disabled={disabled}
              variant="outline"
              onClick={() => {
                setPickerTab('upload');
                setPickerOpen(true);
              }}
              className="text-xs h-8 px-3 gap-1.5 border-border/80 text-text-muted hover:text-foreground"
            >
              <UploadCloud className="size-3.5" aria-hidden />
              <span>
                {mode === 'audio' ? 'Tải audio lên' : 'Tải ảnh lên'}
              </span>
            </Button>
          </div>
        </div>
      ) : (
        /* Media Attached Card */
        <div
          id={`media-field-${name}`}
          className="space-y-3.5 rounded-2xl border border-border/80 bg-surface p-4 sm:p-5 shadow-xs transition-all"
        >
          {mode === 'audio' ? (
            /* Audio Attached Layout */
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40 pb-2.5">
                <div className="space-y-0.5">
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Volume2 className="size-4 text-primary" aria-hidden />
                    <span>
                      {resolvedMedia?.altText || 'Tệp âm thanh phát âm'}
                    </span>
                  </h4>
                  <p className="text-xs text-text-muted">
                    {[
                      resolvedMedia?.locale,
                      resolvedMedia?.accent,
                      resolvedMedia?.source ? `Nguồn: ${resolvedMedia.source}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Chưa có thông tin giọng đọc / nguồn'}
                  </p>
                </div>
              </div>

              {/* Audio Player */}
              <AdminAudioPlayer
                media={resolvedMedia}
                label={resolvedMedia?.altText || 'Phát âm'}
              />
            </div>
          ) : (
            /* Image Attached Layout */
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              {/* Thumbnail Preview */}
              <div className="relative aspect-video w-full sm:w-48 sm:shrink-0 overflow-hidden rounded-xl border border-border/70 bg-muted/30">
                <ImagePreviewThumb media={resolvedMedia} />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Xem ảnh kích thước lớn"
                  className="absolute bottom-1.5 right-1.5 rounded-lg bg-black/60 p-1 text-white hover:bg-black/80 transition-colors cursor-pointer"
                >
                  <Maximize2 className="size-3" />
                </button>
              </div>

              {/* Image Info */}
              <div className="flex-1 space-y-1.5">
                <h4 className="text-sm font-bold text-foreground">
                  {resolvedMedia?.altText || 'Chưa có mô tả alt text'}
                </h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  Nguồn: <strong className="text-foreground">{resolvedMedia?.source || 'Không rõ'}</strong>
                  {resolvedMedia?.attribution ? ` · Ghi công: ${resolvedMedia.attribution}` : ''}
                  {resolvedMedia?.license ? ` · Giấy phép: ${resolvedMedia.license}` : ''}
                </p>
              </div>
            </div>
          )}

          {/* DRAFT Warning Note */}
          {isDraft && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-500/10 p-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-700" aria-hidden />
              <p className="leading-relaxed">
                Tệp đang ở trạng thái <strong>DRAFT / Chờ duyệt</strong>. Tệp đã được gắn vào bản nháp để lưu, nhưng chủ đề sẽ chỉ có thể xuất bản sau khi tệp được Quản trị viên duyệt (APPROVED).
              </p>
            </div>
          )}

          {/* Technical Info & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2.5">
            {/* Technical ID badge */}
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
              <span className="rounded-md border border-border/50 bg-muted/40 px-2 py-0.5">
                ID: {value}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCopyId}
                className="h-6 px-1.5 text-[10px] gap-1 text-text-muted hover:text-foreground"
              >
                {copiedId ? (
                  <Check className="size-3 text-emerald-600" />
                ) : (
                  <Copy className="size-3" />
                )}
                <span>{copiedId ? 'Đã sao chép' : 'Sao chép ID'}</span>
              </Button>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'image' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLightboxOpen(true)}
                  className="h-8 gap-1 text-xs"
                >
                  <Maximize2 className="size-3" />
                  <span>Xem lớn</span>
                </Button>
              )}

              {mode === 'image' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setPickerTab('discovery');
                    setPickerOpen(true);
                  }}
                  className="h-8 gap-1.5 text-xs font-semibold text-primary border-primary/40 hover:bg-primary/10"
                >
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Tìm ảnh khác</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setPickerTab('tts');
                    setPickerOpen(true);
                  }}
                  className="h-8 gap-1.5 text-xs font-semibold text-primary border-primary/40 hover:bg-primary/10"
                >
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Tạo TTS khác</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setPickerTab('library');
                  setPickerOpen(true);
                }}
                className="h-8 gap-1.5 text-xs font-semibold"
              >
                <Library className="size-3.5 text-primary" />
                <span>{mode === 'audio' ? 'Thay audio' : 'Thay ảnh'}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setUnlinkConfirmOpen(true)}
                className="h-8 gap-1.5 text-xs text-error hover:bg-error/10 hover:text-error border-error/30"
              >
                <Link2Off className="size-3.5" />
                <span>Bỏ liên kết</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Helper text if any */}
      {helperText && (
        <p className="text-xs text-text-muted">{helperText}</p>
      )}

      {/* Field Error if any */}
      {error && (
        <p className="text-xs font-semibold text-error">{error}</p>
      )}

      {/* Media Picker Modal */}
      <AdminMediaPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        mode={mode}
        currentMediaId={value}
        onSelectMedia={handleSelectFromPicker}
        title={pickerTitle}
        contextHint={contextHint}
        initialTab={pickerTab}
        mediaContext={mediaContext}
        selectButtonLabel={
          mode === 'audio'
            ? 'Gắn audio vào từ'
            : 'Gắn ảnh vào nghĩa'
        }
      />

      {/* Image Lightbox Dialog */}
      {mode === 'image' && (
        <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
          <DialogContent className="max-w-3xl rounded-2xl border-border/80 bg-surface p-6">
            <DialogHeader className="border-b border-border/40 pb-3">
              <DialogTitle className="text-lg font-bold text-foreground">
                {resolvedMedia?.altText || 'Xem ảnh chi tiết'}
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted">
                {resolvedMedia?.source ? `Nguồn: ${resolvedMedia.source}` : ''}
                {resolvedMedia?.license ? ` · Giấy phép: ${resolvedMedia.license}` : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border/70 bg-muted/30 my-2">
              <ImagePreviewThumb media={resolvedMedia} fullsize />
            </div>

            <div className="flex items-center justify-between pt-2 text-xs text-text-muted font-mono">
              <span>ID: {value}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLightboxOpen(false)}
                className="text-xs"
              >
                Đóng
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Unlink Confirmation Dialog */}
      <Dialog open={unlinkConfirmOpen} onOpenChange={setUnlinkConfirmOpen}>
        <DialogContent className="max-w-md rounded-2xl border-border/80 bg-surface p-6">
          <DialogHeader className="space-y-2">
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <Link2Off className="size-5 text-error" />
              <span>
                {mode === 'audio' ? 'Bỏ liên kết audio?' : 'Bỏ liên kết hình ảnh?'}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted leading-relaxed">
              Thao tác này sẽ gỡ tệp {mode === 'audio' ? 'âm thanh' : 'hình ảnh'} khỏi bản nháp. Tệp gốc trong thư viện media không bị xóa. Hãy nhấn &quot;Lưu bản nháp&quot; để lưu lại thay đổi.
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-end gap-2.5 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setUnlinkConfirmOpen(false)}
              className="text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleUnlink}
              className="text-xs font-semibold"
            >
              Xác nhận bỏ liên kết
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ImagePreviewThumb({
  media,
  fullsize = false,
}: {
  media: AdminMedia | null;
  fullsize?: boolean;
}) {
  const { session } = useAuth();
  const directUrl = safeMediaUrl(media?.publicUrl ?? null);
  const [privateUrl, setPrivateUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (directUrl || !media?.storageProvider || !media?.id) return;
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
  }, [directUrl, media?.id, media?.storageProvider, session]);

  const url = directUrl ?? privateUrl;

  if (url && !loadError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={media?.altText ?? ''}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setLoadError(true)}
        className={`h-full w-full ${fullsize ? 'object-contain' : 'object-cover'}`}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-text-muted">
      <ImageIcon className="size-6 opacity-40" aria-hidden />
      <span className="text-xs font-medium">Chưa có ảnh xem trước</span>
    </div>
  );
}

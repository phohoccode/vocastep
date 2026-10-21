'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  ImageIcon,
  UploadCloud,
  Library,
  Copy,
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AdminTopic, AdminMedia } from '@/lib/admin-types';
import { StatusBadge, safeMediaUrl, ConfirmAction } from './admin-controls';
import { TopicMediaPickerModal } from './topic-media-picker-modal';
import { MediaUpload } from './media-upload';
import { primaryButton, secondaryButton } from '@/components/ui';

interface TopicCoverManagerProps {
  topic: AdminTopic;
  disabled?: boolean;
  busy?: boolean;
  onCoverChange: (mediaId: string | null) => Promise<void>;
}

export function TopicCoverManager({
  topic,
  disabled = false,
  busy = false,
  onCoverChange,
}: TopicCoverManagerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploadExpanded, setUploadExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const coverMedia = topic.coverMedia;
  const hasCover = !!topic.coverMediaId;
  const isDraft = coverMedia?.status === 'DRAFT';

  const handleCopyId = () => {
    if (!topic.coverMediaId) return;
    void navigator.clipboard.writeText(topic.coverMediaId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSelectFromLibrary = async (media: AdminMedia) => {
    setFeedback(null);
    await onCoverChange(media.id);
    setPickerOpen(false);
    if (media.status === 'DRAFT') {
      setFeedback(
        'Đã đặt ảnh bìa (DRAFT). Lưu ý: Chủ đề chỉ có thể xuất bản khi ảnh bìa được duyệt (APPROVED).',
      );
    } else {
      setFeedback('Đã cập nhật ảnh bìa từ thư viện thành công.');
    }
  };

  const handleUploadSuccess = async (media: AdminMedia) => {
    setUploadExpanded(false);
    await onCoverChange(media.id);
    setFeedback(
      'Tải ảnh lên thành công và đã gắn làm ảnh bìa (DRAFT). Để xuất bản chủ đề, hãy duyệt ảnh trong mục Quản lý Media.',
    );
  };

  const handleRemoveCover = async () => {
    setFeedback(null);
    await onCoverChange(null);
    setFeedback('Đã gỡ ảnh bìa khỏi chủ đề.');
  };

  return (
    <Card className="min-w-0 space-y-5 rounded-2xl border border-border/80 bg-surface p-6 sm:p-7 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ImageIcon className="size-5 text-primary" aria-hidden />
            <span>Ảnh bìa chủ đề</span>
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            Ảnh bìa hiển thị trên thẻ bài học của học viên. Khi xuất bản (PUBLISHED), ảnh phải ở trạng thái đã duyệt (APPROVED).
          </p>
        </div>

        {hasCover && coverMedia && (
          <StatusBadge status={coverMedia.status} />
        )}
      </div>

      {/* Feedback notice if any */}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-xs font-semibold text-primary"
        >
          {feedback}
        </div>
      )}

      {/* Main Cover Display */}
      {hasCover ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {/* Thumbnail Preview */}
            <div className="relative aspect-video w-full sm:w-64 sm:shrink-0 overflow-hidden rounded-xl border border-border/70 bg-muted/30 shadow-xs">
              {coverMedia?.publicUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeMediaUrl(coverMedia.publicUrl) ?? coverMedia.publicUrl}
                  alt={coverMedia.altText ?? 'Ảnh bìa chủ đề'}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-text-muted">
                  <ImageIcon className="size-8 text-primary/40" aria-hidden />
                  <span className="text-xs font-medium">Chưa có URL xem trước</span>
                </div>
              )}
            </div>

            {/* Cover Metadata & Actions */}
            <div className="flex-1 space-y-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {coverMedia?.altText || 'Ảnh bìa chưa có mô tả (alt text)'}
                </h3>
                <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                  Nguồn: <strong className="text-foreground">{coverMedia?.source || 'Không rõ'}</strong>
                  {coverMedia?.attribution ? ` · Ghi công: ${coverMedia.attribution}` : ''}
                  {coverMedia?.license ? ` · Giấy phép: ${coverMedia.license}` : ''}
                </p>
              </div>

              {/* Status Warning if DRAFT */}
              {isDraft && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/60 bg-amber-500/10 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                  <div className="space-y-0.5">
                    <p className="font-semibold">Ảnh bìa đang ở trạng thái DRAFT / chờ duyệt</p>
                    <p className="text-amber-800 leading-relaxed">
                      Để xuất bản chủ đề này, ảnh bìa cần được duyệt (APPROVED) trong mục Quản lý Media.
                    </p>
                  </div>
                </div>
              )}

              {/* Advanced Technical Details */}
              <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-text-muted">
                <span className="rounded-md border border-border/50 bg-muted/40 px-2 py-0.5">
                  ID: {topic.coverMediaId}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyId}
                  className="h-6 px-2 text-[11px] gap-1 text-text-muted hover:text-foreground"
                >
                  {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                  <span>{copied ? 'Đã sao chép' : 'Sao chép ID'}</span>
                </Button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Button
                  type="button"
                  className={`${secondaryButton} gap-1.5 text-xs`}
                  disabled={disabled || busy}
                  onClick={() => setPickerOpen(true)}
                >
                  <Library className="size-3.5 text-primary" aria-hidden />
                  <span>Chọn ảnh khác từ thư viện</span>
                </Button>

                <Button
                  type="button"
                  className={`${secondaryButton} gap-1.5 text-xs`}
                  disabled={disabled || busy}
                  onClick={() => setUploadExpanded((prev) => !prev)}
                >
                  <UploadCloud className="size-3.5 text-primary" aria-hidden />
                  <span>{uploadExpanded ? 'Thu gọn tải ảnh' : 'Tải ảnh mới'}</span>
                  {uploadExpanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                </Button>

                <ConfirmAction
                  label="Gỡ ảnh bìa"
                  description="Gỡ liên kết ảnh bìa khỏi chủ đề này. Tệp ảnh trong thư viện media không bị xóa."
                  disabled={disabled || busy}
                  onConfirm={handleRemoveCover}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="space-y-4 rounded-2xl border border-dashed border-border/80 bg-muted/10 p-6 sm:p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted/40 text-text-muted">
            <ImageIcon className="size-6 text-primary/70" aria-hidden />
          </div>

          <div className="mx-auto max-w-md space-y-1">
            <h3 className="text-base font-bold text-foreground">
              Chưa có ảnh bìa cho chủ đề
            </h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Bạn có thể chọn ảnh có sẵn đã được duyệt từ thư viện media hoặc tải ảnh mới lên trực tiếp.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              type="button"
              className={`${primaryButton} gap-2 text-xs`}
              disabled={disabled || busy}
              onClick={() => setPickerOpen(true)}
            >
              <Library className="size-4" aria-hidden />
              <span>Chọn từ thư viện ảnh</span>
            </Button>

            <Button
              type="button"
              className={`${secondaryButton} gap-2 text-xs`}
              disabled={disabled || busy}
              onClick={() => setUploadExpanded((prev) => !prev)}
            >
              <UploadCloud className="size-4 text-primary" aria-hidden />
              <span>{uploadExpanded ? 'Đóng form tải ảnh' : 'Tải ảnh mới lên'}</span>
              {uploadExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </Button>
          </div>
        </div>
      )}

      {/* Collapsible Inline Upload Section */}
      {uploadExpanded && (
        <div className="mt-4 border-t border-border/50 pt-5">
          <MediaUpload
            restrictType="IMAGE"
            autoOpen
            title="Tải ảnh bìa mới cho chủ đề"
            description="Tệp tải lên sẽ ở trạng thái DRAFT và được tự động đặt làm ảnh bìa của chủ đề này."
            onSuccess={handleUploadSuccess}
          />
        </div>
      )}

      {/* Library Picker Modal */}
      <TopicMediaPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        currentMediaId={topic.coverMediaId}
        onSelectMedia={handleSelectFromLibrary}
        onOpenUpload={() => setUploadExpanded(true)}
      />
    </Card>
  );
}

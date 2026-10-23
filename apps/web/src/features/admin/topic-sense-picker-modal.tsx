'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  Plus,
  Check,
  Loader2,
  BookOpen,
  AlertTriangle,
  ExternalLink,
  Copy,
  ChevronRight,
  Filter,
  FileText,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { AdminTopic } from '@/lib/admin-types';
import { StatusBadge } from './admin-controls';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';

interface TopicSensePickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: AdminTopic;
  onAttachSense: (
    senseId: string,
    displayOrder: number,
    note?: string,
  ) => Promise<void>;
}

export function TopicSensePickerModal({
  open,
  onOpenChange,
  topic,
  onAttachSense,
}: TopicSensePickerModalProps) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [onlyMatchingCefr, setOnlyMatchingCefr] = useState(true);
  const [page, setPage] = useState(1);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState<{
    id: string;
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  // Note states per sense
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});

  const toggleNote = (senseId: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(senseId)) {
        next.delete(senseId);
      } else {
        next.add(senseId);
      }
      return next;
    });
  };

  const handleNoteChange = (senseId: string, value: string) => {
    setNotes((prev) => ({ ...prev, [senseId]: value }));
    if (value.length > 255) {
      setNoteErrors((prev) => ({
        ...prev,
        [senseId]: 'Ghi chú không được vượt quá 255 ký tự.',
      }));
    } else {
      setNoteErrors((prev) => {
        const next = { ...prev };
        delete next[senseId];
        return next;
      });
    }
  };

  // Compute attached sense IDs from topic vocabulary
  const attachedIds = new Set(
    topic.vocabulary?.map((v) => v.vocabularySenseId) ?? [],
  );

  // Next display order calculation
  const nextOrder =
    (topic.vocabulary?.reduce(
      (max, item) => Math.max(max, item.displayOrder),
      0,
    ) ?? 0) + 1;

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load entries using standard useResource
  const loadEntries = useCallback(async () => {
    if (!open) return null;
    return session.authenticated((token) =>
      adminApi.entries(token, {
        search: debouncedSearch.trim() || undefined,
        page,
        limit: 10,
      }),
    );
  }, [open, session, debouncedSearch, page]);

  const {
    data: entriesPage,
    loading,
    error,
    retry,
  } = useResource(
    loadEntries,
    `sense-picker:${open}:${debouncedSearch}:${page}`,
  );

  const handleCopy = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleAttach = async (senseId: string) => {
    if (attachingId) return;

    const rawNote = notes[senseId] ?? '';
    if (rawNote.length > 255) {
      setNoteErrors((prev) => ({
        ...prev,
        [senseId]: 'Ghi chú không được vượt quá 255 ký tự.',
      }));
      setRowFeedback({
        id: senseId,
        message: 'Ghi chú vượt quá 255 ký tự cho phép.',
        type: 'error',
      });
      return;
    }

    const trimmed = rawNote.trim();
    const finalNote = trimmed.length > 0 ? trimmed : undefined;

    setAttachingId(senseId);
    setRowFeedback(null);
    try {
      await onAttachSense(senseId, nextOrder, finalNote);
      setRowFeedback({
        id: senseId,
        message: 'Đã thêm vào chủ đề thành công.',
        type: 'success',
      });
      // Clear note state on success
      setNotes((prev) => {
        const next = { ...prev };
        delete next[senseId];
        return next;
      });
      setExpandedNotes((prev) => {
        const next = new Set(prev);
        next.delete(senseId);
        return next;
      });
      setNoteErrors((prev) => {
        const next = { ...prev };
        delete next[senseId];
        return next;
      });
    } catch (err) {
      let message = 'Không thể thêm nghĩa vào chủ đề.';
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          message =
            'Nghĩa này đã được liên kết với chủ đề hoặc số thứ tự bị trùng.';
        } else if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          message = err.details
            .map((d) => `${d.field}: ${d.messages.join(', ')}`)
            .join('; ');
        } else if (err.code === 'LEVEL_MISMATCH') {
          message = 'Cấp độ CEFR của nghĩa không khớp với chủ đề.';
        } else if (err.status === 403) {
          message = 'Bạn không có quyền thực hiện thao tác này.';
        } else if (err.status === 404) {
          message = 'Chủ đề hoặc nghĩa từ vựng không tồn tại.';
        } else {
          message = err.message || message;
        }
      } else if (err instanceof Error) {
        message = err.message;
      }
      setRowFeedback({
        id: senseId,
        message,
        type: 'error',
      });
    } finally {
      setAttachingId(null);
    }
  };

  const errorMessage =
    error instanceof Error
      ? error.message
      : error
        ? 'Không thể tải danh sách từ vựng.'
        : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92vh] max-w-4xl overflow-y-auto rounded-2xl border-border/80 bg-surface p-6 sm:p-7 shadow-card"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
        }}
      >
        <DialogHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
              <BookOpen className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                Thêm từ & nghĩa vào chủ đề
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted mt-1 flex flex-wrap items-center gap-2">
                <span>
                  Chủ đề: <strong className="text-foreground">{topic.title}</strong>
                </span>
                <span className="text-border">•</span>
                <span className="inline-flex items-center gap-1">
                  CEFR:
                  <Badge
                    variant="outline"
                    className="font-bold text-[11px] px-1.5 py-0"
                  >
                    {topic.cefrLevel}
                  </Badge>
                </span>
                <span className="text-border">•</span>
                <span className="inline-flex items-center gap-1 font-medium">
                  Thứ tự kế tiếp: <strong className="font-mono text-foreground">#{nextOrder}</strong>
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Search & Filter Controls */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-64 flex-1">
              <Search
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                id="sense-picker-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo từ tiếng Anh (ví dụ: apple, book, hotel...)"
                className={`${inputClass} pl-9 text-xs h-10`}
                autoFocus
              />
            </div>

            <Button
              type="button"
              variant={onlyMatchingCefr ? 'default' : 'outline'}
              size="sm"
              onClick={() => setOnlyMatchingCefr((prev) => !prev)}
              className="text-xs gap-1.5 h-11"
            >
              <Filter className="size-3.5" aria-hidden />
              <span>
                {onlyMatchingCefr
                  ? `Chỉ hiện CEFR ${topic.cefrLevel}`
                  : 'Hiện tất cả CEFR'}
              </span>
            </Button>
          </div>

          <p className="text-[11px] text-text-muted">
            Chọn nghĩa có cấp độ CEFR trùng khớp với chủ đề (<strong>{topic.cefrLevel}</strong>). Thứ tự liên kết tự động gán kế tiếp: <strong className="font-mono">{nextOrder}</strong>.
          </p>
        </div>

        {/* Feedback message */}
        {rowFeedback && (
          <div
            role="status"
            className={`rounded-xl border p-3 text-xs font-semibold ${
              rowFeedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-500/10 text-emerald-800'
                : 'border-error/30 bg-error/10 text-error'
            }`}
          >
            {rowFeedback.message}
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div className="rounded-xl border border-error/30 bg-error/10 p-4 text-xs text-error">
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
        )}

        {/* Loading state */}
        {loading && !entriesPage ? (
          <div className="space-y-3 py-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-border/40 bg-muted/40"
              />
            ))}
          </div>
        ) : entriesPage && entriesPage.data.length === 0 ? (
          /* Empty Search Results */
          <div className="space-y-4 rounded-2xl border border-dashed border-border/80 bg-muted/10 p-8 text-center">
            <BookOpen className="mx-auto size-8 text-text-muted" aria-hidden />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-foreground">
                Không tìm thấy từ vựng phù hợp
              </h3>
              <p className="text-xs text-text-muted">
                {debouncedSearch
                  ? `Không có kết quả nào cho "${debouncedSearch}".`
                  : 'Chưa có từ vựng nào trong từ điển.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button asChild className={`${primaryButton} text-xs gap-1.5`}>
                <Link
                  href={`/admin/content/entries?topicId=${encodeURIComponent(topic.id)}`}
                  onClick={() => onOpenChange(false)}
                >
                  <Plus className="size-4" aria-hidden />
                  <span>Tạo từ & nghĩa mới trong Content Studio</span>
                  <ExternalLink className="size-3.5 opacity-70" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          /* Results List */
          entriesPage && (
            <div className="space-y-4">
              <div className="space-y-3.5">
                {entriesPage.data.map((entry) => {
                  const filteredSenses = onlyMatchingCefr
                    ? (entry.senses ?? []).filter(
                        (s) => s.cefrLevel === topic.cefrLevel,
                      )
                    : (entry.senses ?? []);

                  if (onlyMatchingCefr && filteredSenses.length === 0) {
                    return null;
                  }

                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-border/70 bg-surface p-4 shadow-2xs space-y-3"
                    >
                      {/* Entry Header */}
                      <div className="flex items-center justify-between gap-3 border-b border-border/40 pb-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className="text-base font-bold text-foreground tracking-tight"
                            lang="en"
                          >
                            {entry.headword}
                          </span>
                          {entry.ipa && (
                            <span className="font-mono text-xs text-text-muted whitespace-nowrap">
                              {entry.ipa}
                            </span>
                          )}
                          <StatusBadge status={entry.status} compact />
                        </div>

                        <Link
                          href={`/admin/content/entries/${encodeURIComponent(entry.id)}?topicId=${encodeURIComponent(topic.id)}`}
                          className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
                          onClick={() => onOpenChange(false)}
                        >
                          <span>Biên tập từ</span>
                          <ChevronRight className="size-3" aria-hidden />
                        </Link>
                      </div>

                      {/* Senses of this Entry */}
                      {filteredSenses.length === 0 ? (
                        <p className="text-xs text-text-muted italic py-1">
                          Từ này chưa có nghĩa nào có cấp độ CEFR{' '}
                          {topic.cefrLevel}.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {filteredSenses.map((sense) => {
                            const isAttached = attachedIds.has(sense.id);
                            const isCefrMismatch =
                              sense.cefrLevel !== topic.cefrLevel;
                            const isArchived = sense.status === 'ARCHIVED';
                            const isAttaching = attachingId === sense.id;
                            const isNoteExpanded = expandedNotes.has(sense.id);
                            const currentNote = notes[sense.id] ?? '';
                            const noteError = noteErrors[sense.id];
                            const hasRowError =
                              rowFeedback?.id === sense.id &&
                              rowFeedback.type === 'error';

                            return (
                              <div
                                key={sense.id}
                                className={`flex flex-col gap-2.5 rounded-xl border p-3 transition-colors ${
                                  isAttached
                                    ? 'border-emerald-200/80 bg-emerald-50/40'
                                    : isCefrMismatch
                                      ? 'border-amber-200/60 bg-amber-50/30'
                                      : hasRowError
                                        ? 'border-error/40 bg-error/5'
                                        : 'border-border/60 bg-muted/20 hover:border-border'
                                }`}
                              >
                                <div className="flex flex-col items-start justify-between gap-3">
                                  <div className="space-y-1.5 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-sm font-bold text-foreground">
                                        {sense.meaningVi}
                                      </span>
                                      <Badge
                                        variant="outline"
                                        className="font-bold text-[10px] px-1.5 py-0"
                                      >
                                        {sense.cefrLevel}
                                      </Badge>
                                      <StatusBadge status={sense.status} compact />

                                      {/* Discreet technical ID with copy */}
                                      <button
                                        type="button"
                                        onClick={(e) => handleCopy(sense.id, e)}
                                        className="inline-flex items-center gap-1 rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-mono text-text-muted hover:bg-muted hover:text-foreground transition-colors"
                                        title="Sao chép ID nghĩa"
                                      >
                                        {copiedId === sense.id ? (
                                          <Check className="size-2.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="size-2.5" />
                                        )}
                                        <span className="truncate max-w-28">{sense.id}</span>
                                        {copiedId === sense.id && (
                                          <span className="text-emerald-600 font-sans font-medium text-[9px]">
                                            Đã chép
                                          </span>
                                        )}
                                      </button>
                                    </div>

                                    {/* Mismatch warning */}
                                    {isCefrMismatch && (
                                      <p className="text-[11px] text-amber-800 flex items-center gap-1">
                                        <AlertTriangle
                                          className="size-3 text-amber-600 shrink-0"
                                          aria-hidden
                                        />
                                        <span>
                                          Cấp độ ({sense.cefrLevel}) không khớp
                                          với chủ đề ({topic.cefrLevel}). Backend
                                          từ chối liên kết khác cấp độ.
                                        </span>
                                      </p>
                                    )}
                                  </div>

                                  {/* Action Buttons */}
                                  <div className="sm:shrink-0 flex items-center gap-2 w-full">
                                    {isAttached ? (
                                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                                        <Check className="size-3.5" aria-hidden />
                                        <span>Đã thêm</span>
                                      </span>
                                    ) : isCefrMismatch ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled
                                        variant="outline"
                                        className="text-xs text-text-muted opacity-60"
                                      >
                                        Khác CEFR
                                      </Button>
                                    ) : isArchived ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled
                                        variant="outline"
                                        className="text-xs text-text-muted opacity-60"
                                      >
                                        Đã lưu trữ
                                      </Button>
                                    ) : (
                                      <div className="flex items-center gap-1.5">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={() => toggleNote(sense.id)}
                                          className={`text-xs h-11 px-2.5 transition-colors ${
                                            isNoteExpanded
                                              ? 'bg-primary/10 text-primary border-primary/30'
                                              : 'text-text-muted hover:text-foreground'
                                          }`}
                                          title={
                                            isNoteExpanded
                                              ? 'Ẩn ô ghi chú'
                                              : 'Thêm ghi chú liên kết (tùy chọn)'
                                          }
                                        >
                                          <FileText className="size-3.5" aria-hidden />
                                          <span>
                                            {isNoteExpanded
                                              ? 'Bỏ ghi chú'
                                              : '+ Ghi chú'}
                                          </span>
                                        </Button>

                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={
                                            isAttaching ||
                                            !!attachingId ||
                                            !!noteError
                                          }
                                          onClick={() =>
                                            void handleAttach(sense.id)
                                          }
                                          className={`${primaryButton} text-xs gap-1.5 h-8 px-3.5 shadow-xs`}
                                        >
                                          {isAttaching ? (
                                            <Loader2 className="size-3 animate-spin" />
                                          ) : (
                                            <Plus className="size-3" />
                                          )}
                                          <span>
                                            {isAttaching
                                              ? 'Đang thêm…'
                                              : 'Thêm vào chủ đề'}
                                          </span>
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Note expansion panel */}
                                {isNoteExpanded &&
                                  !isAttached &&
                                  !isCefrMismatch &&
                                  !isArchived && (
                                    <div className="pt-2 border-t border-border/40 space-y-1.5 w-full">
                                      <div className="flex items-center justify-between text-[11px] text-text-muted">
                                        <label
                                          htmlFor={`sense-note-${sense.id}`}
                                          className="font-medium text-foreground"
                                        >
                                          Ghi chú liên kết (tùy chọn)
                                        </label>
                                        <span
                                          className={`font-mono text-[10px] ${
                                            currentNote.length > 255
                                              ? 'text-error font-bold'
                                              : ''
                                          }`}
                                        >
                                          {currentNote.length}/255
                                        </span>
                                      </div>
                                      <Input
                                        id={`sense-note-${sense.id}`}
                                        value={currentNote}
                                        onChange={(e) =>
                                          handleNoteChange(
                                            sense.id,
                                            e.target.value,
                                          )
                                        }
                                        placeholder="Ghi chú nội bộ cho liên kết này (tối đa 255 ký tự)..."
                                        className={`${inputClass} text-xs h-8 ${
                                          noteError
                                            ? 'border-error ring-1 ring-error'
                                            : ''
                                        }`}
                                        maxLength={300}
                                      />
                                      {noteError && (
                                        <p className="text-[11px] text-error font-medium">
                                          {noteError}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                {/* Inline error feedback for this specific row */}
                                {hasRowError && (
                                  <div className="rounded-lg border border-error/30 bg-error/10 p-2.5 text-xs text-error font-medium">
                                    {rowFeedback.message}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {entriesPage.meta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border/40 pt-3 text-xs text-text-muted">
                  <span>
                    Trang {entriesPage.meta.page} /{' '}
                    {entriesPage.meta.totalPages} ({entriesPage.meta.total} từ)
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
                      disabled={page >= entriesPage.meta.totalPages || loading}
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

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 pt-4">
          <Link
            href={`/admin/content/entries?topicId=${encodeURIComponent(topic.id)}`}
            className="text-xs text-text-muted hover:text-foreground inline-flex items-center gap-1"
            onClick={() => onOpenChange(false)}
          >
            <Plus className="size-3 text-primary" aria-hidden />
            <span>Tạo từ mới nếu chưa có trong danh mục</span>
          </Link>

          <Button
            type="button"
            className={`${secondaryButton} text-xs`}
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

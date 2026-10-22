'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  FolderOpen,
  ImageIcon,
  ImagePlay,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  EmptyState,
  Loading,
  PageHeading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { ApiClientError } from '@/lib/api-client';
import type {
  AdminEntry,
  AdminEntrySummary,
  AdminMedia,
  AdminTopic,
  TopicReadinessResult,
} from '@/lib/admin-types';
import { evaluatePublicationReadiness } from '../admin-errors';
import { EnrichmentModal } from '../enrichment/enrichment-modal';
import { safeMediaUrl } from '../admin-controls';

export function ReviewQueue() {
  const { session } = useAuth();

  // Active review tab: 'TOPICS' | 'MEDIA' | 'ENTRIES'
  const [activeTab, setActiveTab] = useState<'TOPICS' | 'MEDIA' | 'ENTRIES'>('TOPICS');

  // Tab 1: Draft Topics state
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [serverReadiness, setServerReadiness] = useState<Record<string, TopicReadinessResult>>({});
  const [loadingReadinessId, setLoadingReadinessId] = useState<string | null>(null);

  // Tab 2: Media Review Queue state
  const [mediaList, setMediaList] = useState<AdminMedia[]>([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [approvingMediaId, setApprovingMediaId] = useState<string | null>(null);
  const [mediaFeedback, setMediaFeedback] = useState<string | null>(null);

  // Tab 3: Dictionary Enrichment state
  const [entries, setEntries] = useState<AdminEntrySummary[]>([]);
  const [isLoadingEntries, setIsLoadingEntries] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [selectedEntryForEnrichment, setSelectedEntryForEnrichment] =
    useState<AdminEntry | null>(null);
  const [isOpeningEnrichment, setIsOpeningEnrichment] = useState<string | null>(null);

  // Fetch Draft Topics
  const loadDraftTopics = useCallback(async () => {
    setIsLoadingTopics(true);
    setTopicsError(null);
    try {
      const res = await session.authenticated((token) =>
        adminApi.allTopics(token, { status: 'DRAFT' }),
      );
      setTopics(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setTopicsError(err.message || 'Lỗi khi tải danh sách chủ đề');
      } else {
        setTopicsError('Không thể kết nối máy chủ để tải chủ đề');
      }
    } finally {
      setIsLoadingTopics(false);
    }
  }, [session]);

  // Check server readiness for a topic
  const handleCheckServerReadiness = async (topicId: string) => {
    setLoadingReadinessId(topicId);
    try {
      const res = await session.authenticated((token) =>
        adminApi.readiness(token, topicId),
      );
      setServerReadiness((prev) => ({ ...prev, [topicId]: res.data }));
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setMediaFeedback(
          `Lỗi kiểm tra server: ${err.message || 'Không thể kiểm tra điều kiện xuất bản'}`,
        );
      } else {
        setMediaFeedback('Lỗi kết nối khi gửi yêu cầu kiểm tra tới máy chủ.');
      }
    } finally {
      setLoadingReadinessId(null);
    }
  };

  // Fetch Media in DRAFT status
  const loadDraftMedia = useCallback(async () => {
    setIsLoadingMedia(true);
    setMediaError(null);
    try {
      const res = await session.authenticated((token) =>
        adminApi.media(token, { status: 'DRAFT', limit: 50 }),
      );
      setMediaList(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setMediaError(err.message || 'Lỗi khi tải danh sách media');
      } else {
        setMediaError('Không thể kết nối máy chủ để tải media');
      }
    } finally {
      setIsLoadingMedia(false);
    }
  }, [session]);

  // Fetch Entries
  const loadEntries = useCallback(async () => {
    setIsLoadingEntries(true);
    setEntriesError(null);
    try {
      const res = await session.authenticated((token) =>
        adminApi.entries(token, { limit: 50 }),
      );
      setEntries(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setEntriesError(err.message || 'Lỗi khi tải danh sách từ vựng');
      } else {
        setEntriesError('Không thể kết nối máy chủ để tải từ vựng');
      }
    } finally {
      setIsLoadingEntries(false);
    }
  }, [session]);

  // Load data based on active tab
  useEffect(() => {
    if (activeTab === 'TOPICS') void loadDraftTopics();
    if (activeTab === 'MEDIA') void loadDraftMedia();
    if (activeTab === 'ENTRIES') void loadEntries();
  }, [activeTab, loadDraftTopics, loadDraftMedia, loadEntries]);

  // Approve Media handler
  const handleApproveMedia = async (mediaId: string) => {
    setApprovingMediaId(mediaId);
    setMediaFeedback(null);
    try {
      await session.authenticated((token) =>
        adminApi.approveMedia(token, mediaId),
      );
      setMediaFeedback(`Đã duyệt tài nguyên media thành công!`);
      await loadDraftMedia();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setMediaFeedback(`Lỗi duyệt: ${err.message || 'Thao tác bị từ chối'}`);
      } else {
        setMediaFeedback('Lỗi kết nối khi gửi yêu cầu duyệt.');
      }
    } finally {
      setApprovingMediaId(null);
    }
  };

  const handleOpenEnrichment = async (entryId: string) => {
    setIsOpeningEnrichment(entryId);
    try {
      const res = await session.authenticated((token) =>
        adminApi.entry(token, entryId),
      );
      setSelectedEntryForEnrichment(res.data);
    } catch {
      // Handled
    } finally {
      setIsOpeningEnrichment(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <PageHeading
          step="Content Studio · Biên tập"
          title="Hàng đợi Kiểm duyệt & Đánh giá Sẵn sàng"
        >
          <p>
            Thẩm định chất lượng nội dung, phê duyệt tài nguyên media và kiểm
            tra điều kiện trước khi xuất bản học tập.
          </p>
        </PageHeading>

        <Button
          type="button"
          variant="outline"
          className={`${secondaryButton} gap-2 shadow-xs`}
          onClick={() => {
            if (activeTab === 'TOPICS') void loadDraftTopics();
            if (activeTab === 'MEDIA') void loadDraftMedia();
            if (activeTab === 'ENTRIES') void loadEntries();
          }}
        >
          <RefreshCw className="size-4" aria-hidden />
          <span>Làm mới</span>
        </Button>
      </div>

      {/* Tabs Switcher Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-3">
        <Button
          type="button"
          variant={activeTab === 'TOPICS' ? 'default' : 'ghost'}
          onClick={() => setActiveTab('TOPICS')}
          className="gap-2 rounded-xl text-xs font-bold"
        >
          <FolderOpen className="size-4" aria-hidden />
          <span>Chủ đề cần hoàn thiện</span>
          {topics.length > 0 && (
            <Badge className="bg-primary/20 text-primary hover:bg-primary/20 text-[10px] ml-1">
              {topics.length}
            </Badge>
          )}
        </Button>

        <Button
          type="button"
          variant={activeTab === 'MEDIA' ? 'default' : 'ghost'}
          onClick={() => setActiveTab('MEDIA')}
          className="gap-2 rounded-xl text-xs font-bold"
        >
          <ImagePlay className="size-4" aria-hidden />
          <span>Kiểm duyệt Media (DRAFT)</span>
          {mediaList.length > 0 && (
            <Badge className="bg-amber-500/20 text-amber-900 dark:text-amber-300 hover:bg-amber-500/20 text-[10px] ml-1">
              {mediaList.length}
            </Badge>
          )}
        </Button>

        <Button
          type="button"
          variant={activeTab === 'ENTRIES' ? 'default' : 'ghost'}
          onClick={() => setActiveTab('ENTRIES')}
          className="gap-2 rounded-xl text-xs font-bold"
        >
          <BookOpen className="size-4" aria-hidden />
          <span>Làm giàu từ điển (Enrichment)</span>
        </Button>
      </div>

      {/* Feedback notice */}
      {mediaFeedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-xs font-semibold text-primary shadow-2xs"
        >
          <span>{mediaFeedback}</span>
          <button
            type="button"
            onClick={() => setMediaFeedback(null)}
            className="text-primary/70 hover:text-primary cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* TAB 1: TOPIC READINESS CHECKLIST */}
      {activeTab === 'TOPICS' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border/70 bg-surface/90 p-4 text-xs text-text-muted leading-relaxed">
            <strong className="text-foreground">Nguyên tắc xuất bản:</strong> Mỗi chủ
            đề chỉ được phép xuất bản khi thỏa mãn đầy đủ 5 tiêu chí: Thông tin cơ
            bản, tối thiểu 5 nghĩa từ vựng, cấp độ CEFR đồng nhất, ảnh minh họa
            được duyệt (APPROVED), và phát âm audio được duyệt (APPROVED).
          </div>

          {isLoadingTopics ? (
            <Loading>Đang tải danh sách chủ đề DRAFT…</Loading>
          ) : topicsError ? (
            <Card className="p-6 text-center text-xs text-destructive">
              {topicsError}
            </Card>
          ) : topics.length === 0 ? (
            <EmptyState>
              <p className="font-semibold text-foreground text-sm">
                Không có chủ đề DRAFT nào
              </p>
              <p className="text-xs text-text-muted mt-1">
                Tất cả các chủ đề hiện tại đã được xuất bản hoặc chưa có chủ đề nào trong cơ sở dữ liệu.
              </p>
            </EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
              {topics.map((t) => {
                const readiness = evaluatePublicationReadiness(t);

                return (
                  <Card
                    key={t.id}
                    className="rounded-2xl border border-border/80 bg-surface/95 p-5 shadow-xs space-y-4 hover:border-primary/40 transition-all flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-primary/10 text-primary border-primary/20 text-xs font-bold">
                            {t.cefrLevel}
                          </Badge>
                          <span className="font-bold text-base text-foreground">
                            {t.title}
                          </span>
                        </div>
                        <Badge
                          className={
                            readiness.isReady
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-xs font-semibold'
                              : 'bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 text-xs font-semibold'
                          }
                        >
                          {readiness.isReady
                            ? 'Đủ điều kiện xuất bản'
                            : `Chưa đạt (${readiness.passedCount}/${readiness.totalCount})`}
                        </Badge>
                      </div>

                      <p className="text-xs text-text-muted line-clamp-2">
                        {t.description || 'Chưa có mô tả cho chủ đề này.'}
                      </p>

                      {/* Criteria Mini Checklist */}
                      <div className="space-y-1.5 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                        {readiness.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-1.5">
                              {item.passed ? (
                                <CheckCircle2 className="size-3.5 text-emerald-600" />
                              ) : (
                                <CircleAlert className="size-3.5 text-amber-700" />
                              )}
                              <span
                                className={
                                  item.passed
                                    ? 'text-foreground'
                                    : 'text-amber-900 dark:text-amber-300 font-medium'
                                }
                              >
                                {item.label}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-text-muted">
                              {item.currentValue}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Server Authority Inspection */}
                      {serverReadiness[t.id] ? (
                        <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground flex items-center gap-1.5">
                              <ShieldCheck className="size-3.5 text-primary" />
                              <span>Thẩm định Server (/readiness)</span>
                            </span>
                            <Badge
                              className={
                                serverReadiness[t.id].canPublish
                                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px]'
                                  : 'bg-destructive/15 text-destructive text-[10px]'
                              }
                            >
                              {serverReadiness[t.id].canPublish
                                ? 'Đủ điều kiện xuất bản'
                                : 'Chưa đủ điều kiện'}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-text-muted space-y-1">
                            <p>
                              Học tập:{' '}
                              <strong
                                className={
                                  serverReadiness[t.id].learningReady
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-amber-800 dark:text-amber-300'
                                }
                              >
                                {serverReadiness[t.id].learningReady
                                  ? 'Sẵn sàng'
                                  : 'Chưa đủ điều kiện'}
                              </strong>
                            </p>
                            {serverReadiness[t.id].publicationIssues.length > 0 && (
                              <ul className="list-disc list-inside text-destructive space-y-0.5">
                                {serverReadiness[t.id].publicationIssues.map(
                                  (issue, idx) => (
                                    <li key={idx}>
                                      {issue.messages.join(', ')} ({issue.field})
                                    </li>
                                  ),
                                )}
                              </ul>
                            )}
                          </div>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loadingReadinessId === t.id}
                          onClick={() => handleCheckServerReadiness(t.id)}
                          className="w-full text-xs font-semibold gap-1.5"
                        >
                          {loadingReadinessId === t.id ? (
                            <>
                              <RefreshCw className="size-3.5 animate-spin" />
                              <span>Đang thẩm định từ server…</span>
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="size-3.5 text-primary" />
                              <span>Kiểm tra thẩm định thực tế (Server)</span>
                            </>
                          )}
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-border/50 pt-3 text-xs text-text-muted">
                      <span>Slug: /{t.slug}</span>
                      <Link
                        href={`/admin/content/topics/${encodeURIComponent(t.id)}`}
                        className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                      >
                        <span>Xem checklist & Biên tập</span>
                        <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MEDIA REVIEW QUEUE */}
      {activeTab === 'MEDIA' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-300 leading-relaxed space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <ShieldAlert className="size-4 text-amber-700" />
              <span>Thẩm định bản quyền và tính an toàn của tài nguyên</span>
            </p>
            <p className="text-text-muted">
              Quản trị viên cần kiểm tra kỹ nguồn gốc (provenance), giấy phép
              (license), và tác giả (attribution). Hệ thống không hỗ trợ duyệt
              hàng loạt một cách mù quáng để tránh vi phạm bản quyền hoặc chèn âm
              thanh/hình ảnh không phù hợp.
            </p>
          </div>

          {isLoadingMedia ? (
            <Loading>Đang tải danh sách media chờ duyệt…</Loading>
          ) : mediaError ? (
            <Card className="p-6 text-center text-xs text-destructive">
              {mediaError}
            </Card>
          ) : mediaList.length === 0 ? (
            <EmptyState>
              <p className="font-semibold text-foreground text-sm">
                Không có media nào đang chờ duyệt
              </p>
              <p className="text-xs text-text-muted mt-1">
                Tất cả các tệp hình ảnh và âm thanh hiện đã được phê duyệt (APPROVED) hoặc lưu trữ.
              </p>
            </EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mediaList.map((m) => {
                const url = safeMediaUrl(m.publicUrl);
                const isAudio = m.type === 'AUDIO';

                return (
                  <Card
                    key={m.id}
                    className="rounded-2xl border border-border/80 bg-surface/95 p-4 shadow-xs space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] text-text-muted"
                        >
                          {m.type}
                        </Badge>
                        <Badge className="bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 text-[10px]">
                          DRAFT
                        </Badge>
                      </div>

                      {/* Preview Box */}
                      <div className="relative rounded-xl border border-border/60 bg-muted/40 p-2 flex items-center justify-center min-h-[140px] overflow-hidden">
                        {isAudio ? (
                          <div className="flex flex-col items-center gap-2 text-center p-3">
                            <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                              <Volume2 className="size-5" />
                            </span>
                            {url ? (
                              <audio
                                src={url}
                                controls
                                className="w-full max-w-[200px] h-8"
                              />
                            ) : (
                              <span className="text-[11px] text-text-muted">
                                URL không an toàn hoặc chưa sẵn sàng
                              </span>
                            )}
                          </div>
                        ) : url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt={m.altText ?? 'Media preview'}
                            className="max-h-36 w-auto object-contain rounded-lg"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-text-muted text-xs">
                            <ImageIcon className="size-6" />
                            <span>Không có xem trước</span>
                          </div>
                        )}
                      </div>

                      {/* Metadata */}
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-foreground truncate">
                          {m.altText || '(Không có mô tả alt)'}
                        </p>
                        <p className="text-text-muted truncate">
                          Nguồn: <strong>{m.source || 'Chưa rõ'}</strong>
                        </p>
                        <p className="text-text-muted truncate">
                          Bản quyền: <strong>{m.license || 'Chưa rõ'}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-border/50 pt-2.5 flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={approvingMediaId === m.id}
                        onClick={() => void handleApproveMedia(m.id)}
                        className={`${primaryButton} h-8 text-xs px-3 gap-1`}
                      >
                        <ShieldCheck className="size-3.5" />
                        <span>
                          {approvingMediaId === m.id ? 'Đang duyệt…' : 'Phê duyệt'}
                        </span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DICTIONARY ENRICHMENT */}
      {activeTab === 'ENTRIES' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border/70 bg-surface/90 p-4 text-xs text-text-muted leading-relaxed">
            <strong className="text-foreground">Làm giàu từ điển:</strong> Tra cứu
            và đối chiếu phát âm IPA, định nghĩa tiếng Anh, ví dụ câu và đề xuất
            cấp độ CEFR từ các từ điển Oxford / Wiktionary. Tra cứu hoàn toàn độc
            lập và an toàn.
          </div>

          {isLoadingEntries ? (
            <Loading>Đang tải danh sách từ vựng…</Loading>
          ) : entriesError ? (
            <Card className="p-6 text-center text-xs text-destructive">
              {entriesError}
            </Card>
          ) : entries.length === 0 ? (
            <EmptyState>
              <p className="font-semibold text-foreground text-sm">
                Không có từ vựng nào
              </p>
              <p className="text-xs text-text-muted mt-1">
                Chưa có từ vựng nào trong từ điển.
              </p>
            </EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map((entry) => (
                <Card
                  key={entry.id}
                  className="rounded-2xl border border-border/80 bg-surface/95 p-4 shadow-xs space-y-3 flex flex-col justify-between hover:border-primary/40 transition-all"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-foreground">
                        {entry.headword}
                      </span>
                      {entry.ipa && (
                        <span className="font-mono text-xs text-text-muted">
                          {entry.ipa}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted">
                      Số nghĩa: <strong>{entry.senses?.length || 0} nghĩa</strong>
                    </p>
                  </div>

                  <div className="border-t border-border/50 pt-2.5 flex items-center justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isOpeningEnrichment === entry.id}
                      onClick={() => void handleOpenEnrichment(entry.id)}
                      className={`${primaryButton} h-8 text-xs gap-1`}
                    >
                      <Sparkles className="size-3.5" />
                      <span>
                        {isOpeningEnrichment === entry.id
                          ? 'Đang mở…'
                          : 'Làm giàu từ điển'}
                      </span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dictionary Enrichment Modal */}
      {selectedEntryForEnrichment && (
        <EnrichmentModal
          entry={selectedEntryForEnrichment}
          open={!!selectedEntryForEnrichment}
          onOpenChange={(isOpen) => {
            if (!isOpen) setSelectedEntryForEnrichment(null);
          }}
          onSuccess={() => {
            setSelectedEntryForEnrichment(null);
            void loadEntries();
          }}
        />
      )}
    </div>
  );
}

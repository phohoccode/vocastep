'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Clock,
  FolderOpen,
  ImageIcon,
  ImagePlay,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  EmptyState,
  Loading,
  PageHeading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { adminImportApi } from '@/lib/admin-import-api';
import { ApiClientError } from '@/lib/api-client';
import type {
  AdminEntry,
  AdminEntrySummary,
  AdminMedia,
  AdminTopic,
  BatchSummary,
  EnrichmentSuggestionDetail,
  TopicReadinessResult,
} from '@/lib/admin-types';
import { evaluatePublicationReadiness } from '../admin-errors';
import { EnrichmentModal } from '../enrichment/enrichment-modal';
import { safeMediaUrl } from '../admin-controls';

export function ReviewQueue() {
  const { session } = useAuth();

  // Active review tab: 'TOPICS' | 'MEDIA' | 'ENTRIES'
  const [activeTab, setActiveTab] = useState<'TOPICS' | 'MEDIA' | 'ENTRIES'>(
    'TOPICS',
  );

  // Tab 1: Draft Topics state
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [serverReadiness, setServerReadiness] = useState<
    Record<string, TopicReadinessResult>
  >({});
  const [loadingReadinessId, setLoadingReadinessId] = useState<string | null>(
    null,
  );

  // Tab 2: Media Review Queue state
  const [mediaList, setMediaList] = useState<AdminMedia[]>([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [approvingMediaId, setApprovingMediaId] = useState<string | null>(null);
  const [mediaFeedback, setMediaFeedback] = useState<string | null>(null);

  // Media Reject Dialog state (ISSUE-04)
  const [rejectingMedia, setRejectingMedia] = useState<AdminMedia | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Media Operations & Safety Discovery (ISSUE-07)
  const [mediaOperations, setMediaOperations] = useState<BatchSummary[]>([]);
  const [isLoadingMediaOps, setIsLoadingMediaOps] = useState(false);
  const [mediaOpsError, setMediaOpsError] = useState<string | null>(null);
  const [retryingMediaOpId, setRetryingMediaOpId] = useState<string | null>(
    null,
  );

  // Tab 3: Dictionary Enrichment state
  const [entries, setEntries] = useState<AdminEntrySummary[]>([]);
  const [isLoadingEntries, setIsLoadingEntries] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [selectedEntryForEnrichment, setSelectedEntryForEnrichment] =
    useState<AdminEntry | null>(null);
  const [isOpeningEnrichment, setIsOpeningEnrichment] = useState<string | null>(
    null,
  );

  // Saved Enrichment Proposal Queue (ISSUE-03)
  const [savedEnrichmentBatches, setSavedEnrichmentBatches] = useState<
    BatchSummary[]
  >([]);
  const [isLoadingSavedEnrichments, setIsLoadingSavedEnrichments] =
    useState(false);
  const [savedEnrichmentsError, setSavedEnrichmentsError] = useState<
    string | null
  >(null);

  // Saved Enrichment Detail & Single-item Decision Dialog
  const [activeEnrichmentBatchId, setActiveEnrichmentBatchId] = useState<
    string | null
  >(null);
  const [enrichmentDetail, setEnrichmentDetail] =
    useState<EnrichmentSuggestionDetail | null>(null);
  const [isLoadingEnrichmentDetail, setIsLoadingEnrichmentDetail] =
    useState(false);
  const [enrichmentDetailError, setEnrichmentDetailError] = useState<
    string | null
  >(null);
  const [confirmSourceRights, setConfirmSourceRights] = useState(false);
  const [confirmCefr, setConfirmCefr] = useState(false);
  const [isDecidingEnrichment, setIsDecidingEnrichment] = useState(false);
  const [enrichmentDecisionError, setEnrichmentDecisionError] = useState<
    string | null
  >(null);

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

  // Check server readiness for a topic (GET /admin/topics/:id/readiness is authoritative)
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

  // Fetch Media Operations from GET /admin/batches?type=MEDIA
  const loadMediaOperations = useCallback(async () => {
    setIsLoadingMediaOps(true);
    setMediaOpsError(null);
    try {
      const res = await session.authenticated((token) =>
        adminImportApi.batches(token, { type: 'MEDIA', limit: 20 }),
      );
      setMediaOperations(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setMediaOpsError(
          err.message || 'Lỗi khi tải danh sách tiến trình media',
        );
      } else {
        setMediaOpsError('Không thể kết nối máy chủ để tải tiến trình media');
      }
    } finally {
      setIsLoadingMediaOps(false);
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

  // Fetch Saved Enrichment Queue from GET /admin/batches?type=ENRICHMENT&status=CANDIDATES_AVAILABLE
  const loadSavedEnrichments = useCallback(async () => {
    setIsLoadingSavedEnrichments(true);
    setSavedEnrichmentsError(null);
    try {
      const res = await session.authenticated((token) =>
        adminImportApi.batches(token, {
          type: 'ENRICHMENT',
          status: 'CANDIDATES_AVAILABLE',
          limit: 50,
        }),
      );
      setSavedEnrichmentBatches(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setSavedEnrichmentsError(
          err.message || 'Lỗi khi tải hàng đợi đề xuất từ điển',
        );
      } else {
        setSavedEnrichmentsError(
          'Không thể kết nối máy chủ để tải hàng đợi đề xuất',
        );
      }
    } finally {
      setIsLoadingSavedEnrichments(false);
    }
  }, [session]);

  // Load data based on active tab
  useEffect(() => {
    if (activeTab === 'TOPICS') void loadDraftTopics();
    if (activeTab === 'MEDIA') {
      void loadDraftMedia();
      void loadMediaOperations();
    }
    if (activeTab === 'ENTRIES') {
      void loadSavedEnrichments();
      void loadEntries();
    }
  }, [
    activeTab,
    loadDraftTopics,
    loadDraftMedia,
    loadMediaOperations,
    loadSavedEnrichments,
    loadEntries,
  ]);

  // Approve Media handler
  const handleApproveMedia = async (mediaId: string) => {
    setApprovingMediaId(mediaId);
    setMediaFeedback(null);
    try {
      await session.authenticated((token) =>
        adminApi.approveMedia(token, mediaId),
      );
      setMediaFeedback('Đã duyệt tài nguyên media thành công!');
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

  // Open Reject Dialog for Media
  const handleOpenRejectDialog = (m: AdminMedia) => {
    setRejectingMedia(m);
    setRejectReason('');
    setRejectError(null);
  };

  // Submit Reject Media handler
  const handleSubmitRejectMedia = async () => {
    if (!rejectingMedia) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 1 || trimmed.length > 500) {
      setRejectError('Lý do từ chối phải từ 1 đến 500 ký tự.');
      return;
    }

    setIsSubmittingReject(true);
    setRejectError(null);
    try {
      await session.authenticated((token) =>
        adminApi.rejectMedia(token, rejectingMedia.id, trimmed),
      );
      setMediaFeedback(
        `Đã từ chối tài nguyên media ${rejectingMedia.id} thành công.`,
      );
      setRejectingMedia(null);
      await loadDraftMedia();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setRejectError(
          err.message || 'Lỗi từ chối tài nguyên media từ máy chủ.',
        );
      } else {
        setRejectError('Lỗi kết nối máy chủ khi gửi lý do từ chối.');
      }
    } finally {
      setIsSubmittingReject(false);
    }
  };

  // Retry Media Operation
  const handleRetryMediaOperation = async (operationId: string) => {
    setRetryingMediaOpId(operationId);
    setMediaFeedback(null);
    try {
      await session.authenticated((token) =>
        adminApi.retryMediaOperation(token, operationId),
      );
      setMediaFeedback(
        `Đã kích hoạt thử lại an toàn cho tiến trình media ${operationId}.`,
      );
      await loadMediaOperations();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setMediaFeedback(
          `Lỗi thử lại: ${err.message || 'Thao tác không được phép'}`,
        );
      } else {
        setMediaFeedback(
          'Lỗi kết nối khi gửi yêu cầu thử lại tiến trình media.',
        );
      }
    } finally {
      setRetryingMediaOpId(null);
    }
  };

  // Open Saved Enrichment Detail
  const handleOpenSavedEnrichmentDetail = async (batchId: string) => {
    setActiveEnrichmentBatchId(batchId);
    setEnrichmentDetail(null);
    setEnrichmentDetailError(null);
    setConfirmSourceRights(false);
    setConfirmCefr(false);
    setEnrichmentDecisionError(null);
    setIsLoadingEnrichmentDetail(true);

    try {
      const res = await session.authenticated((token) =>
        adminApi.enrichmentSuggestion(token, batchId),
      );
      setEnrichmentDetail(res.data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setEnrichmentDetailError(
          err.message || 'Không thể tải chi tiết đề xuất làm giàu từ điển.',
        );
      } else {
        setEnrichmentDetailError('Lỗi kết nối khi tải chi tiết đề xuất.');
      }
    } finally {
      setIsLoadingEnrichmentDetail(false);
    }
  };

  // Submit Single-Item Enrichment Decision
  const handleDecideSavedEnrichment = async (
    action: 'ACCEPT' | 'REJECT',
    candidateId?: string,
  ) => {
    if (!activeEnrichmentBatchId || !enrichmentDetail) return;
    if (action === 'ACCEPT' && !confirmSourceRights) {
      setEnrichmentDecisionError(
        'Bạn phải xác nhận tính hợp lệ của quyền nguồn dữ liệu.',
      );
      return;
    }

    setIsDecidingEnrichment(true);
    setEnrichmentDecisionError(null);

    const idempotencyKey = crypto.randomUUID();
    const payload = {
      key: idempotencyKey,
      expectedRevision: enrichmentDetail.revision,
      expectedTargetHash: enrichmentDetail.targetHash,
      action,
      candidateId:
        action === 'ACCEPT'
          ? candidateId || enrichmentDetail.candidates?.[0]?.id
          : undefined,
      fields: (action === 'ACCEPT' ? ['definitionEn'] : []) as (
        'definitionEn' | 'ipa' | 'collocations' | 'morphology'
      )[],
      overwriteFields: [] as (
        'definitionEn' | 'ipa' | 'collocations' | 'morphology'
      )[],
      confirmSourceRights: true as const,
      confirmCefr: confirmCefr ? (true as const) : undefined,
    };

    try {
      await session.authenticated((token) =>
        adminApi.decideEnrichment(token, activeEnrichmentBatchId, payload),
      );
      setMediaFeedback(
        `Đã ${action === 'ACCEPT' ? 'chấp nhận' : 'từ chối'} đề xuất làm giàu từ điển thành công.`,
      );
      setActiveEnrichmentBatchId(null);
      setEnrichmentDetail(null);
      await loadSavedEnrichments();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setEnrichmentDecisionError(
          err.message || 'Lỗi xử lý quyết định thẩm định đề xuất từ máy chủ.',
        );
      } else {
        setEnrichmentDecisionError('Lỗi kết nối khi gửi quyết định thẩm định.');
      }
    } finally {
      setIsDecidingEnrichment(false);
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
            if (activeTab === 'MEDIA') {
              void loadDraftMedia();
              void loadMediaOperations();
            }
            if (activeTab === 'ENTRIES') {
              void loadSavedEnrichments();
              void loadEntries();
            }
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
          <span>Đề xuất Từ điển (Enrichment Queue)</span>
          {savedEnrichmentBatches.length > 0 && (
            <Badge className="bg-primary/20 text-primary hover:bg-primary/20 text-[10px] ml-1">
              {savedEnrichmentBatches.length}
            </Badge>
          )}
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
            <strong className="text-foreground">Nguyên tắc xuất bản:</strong>{' '}
            Mỗi chủ đề chỉ được phép xuất bản khi thỏa mãn đầy đủ 5 tiêu chí:
            Thông tin cơ bản, tối thiểu 5 nghĩa từ vựng, cấp độ CEFR đồng nhất,
            ảnh minh họa được duyệt (APPROVED), và phát âm audio được duyệt
            (APPROVED). Đánh giá thực tế được xác thực trực tiếp qua máy chủ
            (`/admin/topics/:id/readiness`).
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
                Tất cả các chủ đề hiện tại đã được xuất bản hoặc chưa có chủ đề
                nào trong cơ sở dữ liệu.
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
                            {serverReadiness[t.id].publicationIssues.length >
                              0 && (
                              <ul className="list-disc list-inside text-destructive space-y-0.5">
                                {serverReadiness[t.id].publicationIssues.map(
                                  (issue, idx) => (
                                    <li key={idx}>
                                      {issue.messages.join(', ')} ({issue.field}
                                      )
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

      {/* TAB 2: MEDIA REVIEW QUEUE & OPERATIONS */}
      {activeTab === 'MEDIA' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-300 leading-relaxed space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <ShieldAlert className="size-4 text-amber-700" />
              <span>
                Thẩm định bản quyền, tính an toàn và chi phí tài nguyên media
              </span>
            </p>
            <p className="text-text-muted">
              Quản trị viên cần kiểm tra kỹ nguồn gốc (provenance), giấy phép
              (license), và tính an toàn. Hệ thống không duyệt mù quáng hàng
              loạt. Với tiến trình TTS hoặc AI media, hệ thống tuân thủ nghiêm
              ngặt chính sách phòng tránh chi phí bằng cơ chế không tự động tạo
              lại byte khi chưa xác thực.
            </p>
          </div>

          {/* Section 1: Draft Media Assets */}
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <ImagePlay className="size-4 text-primary" />
              <span>Tài nguyên Media chờ duyệt (DRAFT)</span>
              {mediaList.length > 0 && (
                <Badge variant="outline" className="text-xs">
                  {mediaList.length} tệp
                </Badge>
              )}
            </h3>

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
                  Tất cả các tệp hình ảnh và âm thanh hiện đã được phê duyệt
                  (APPROVED) hoặc lưu trữ.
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

                      {/* Action buttons: Phê duyệt & Từ chối */}
                      <div className="border-t border-border/50 pt-2.5 flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={
                            approvingMediaId === m.id || isSubmittingReject
                          }
                          onClick={() => handleOpenRejectDialog(m)}
                          className="h-8 text-xs px-2.5 text-destructive hover:bg-destructive/10 border-destructive/30"
                        >
                          <XCircle className="size-3.5 mr-1" />
                          <span>Từ chối</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            approvingMediaId === m.id || isSubmittingReject
                          }
                          onClick={() => void handleApproveMedia(m.id)}
                          className={`${primaryButton} h-8 text-xs px-3 gap-1`}
                        >
                          <ShieldCheck className="size-3.5" />
                          <span>
                            {approvingMediaId === m.id
                              ? 'Đang duyệt…'
                              : 'Phê duyệt'}
                          </span>
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Media Operations & Batch Discovery (ISSUE-07) */}
          <div className="space-y-3 border-t border-border/50 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <span>Tiến trình Tạo Media (Operations & Batches)</span>
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadMediaOperations()}
                className="text-xs h-7 gap-1"
              >
                <RefreshCw className="size-3" />
                <span>Tải lại</span>
              </Button>
            </div>

            {isLoadingMediaOps ? (
              <Loading>Đang tải tiến trình media…</Loading>
            ) : mediaOpsError ? (
              <Card className="p-4 text-center text-xs text-destructive">
                {mediaOpsError}
              </Card>
            ) : mediaOperations.length === 0 ? (
              <p className="text-xs text-text-muted italic">
                Chưa có tiến trình media nào được ghi nhận trên máy chủ.
              </p>
            ) : (
              <div className="space-y-3">
                {mediaOperations.map((op) => {
                  const isAmbiguous =
                    op.status === 'UNKNOWN' || op.status === 'FAILED';
                  const canRecover = op.commands?.some(
                    (c) => c.action === 'RECOVER',
                  );

                  return (
                    <Card
                      key={op.id}
                      className="p-4 rounded-xl border border-border/70 bg-surface/90 text-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">
                            {op.id}
                          </span>
                          <Badge
                            variant="outline"
                            className={
                              op.status === 'SUCCEEDED'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                                : op.status === 'FAILED'
                                  ? 'bg-destructive/10 text-destructive border-destructive/30'
                                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-300'
                            }
                          >
                            {op.status}
                          </Badge>
                          {op.policyCheckRequired && (
                            <Badge
                              variant="secondary"
                              className="text-[10px] bg-primary/10 text-primary border-primary/20"
                            >
                              Chính sách kiểm tra bắt buộc
                            </Badge>
                          )}
                        </div>

                        <span className="text-text-muted text-[11px]">
                          Tạo lúc:{' '}
                          {new Date(op.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>

                      {/* Counts breakdown */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-muted/20 p-2 text-[11px]">
                        <div>
                          <span className="text-text-muted">Thành công: </span>
                          <strong className="text-emerald-700 dark:text-emerald-300 font-mono">
                            {op.counts.succeeded}
                          </strong>
                        </div>
                        <div>
                          <span className="text-text-muted">Thất bại: </span>
                          <strong className="text-destructive font-mono">
                            {op.counts.failed}
                          </strong>
                        </div>
                        <div>
                          <span className="text-text-muted">
                            Có thể thử lại:{' '}
                          </span>
                          <strong className="text-amber-700 dark:text-amber-300 font-mono">
                            {op.counts.retryable}
                          </strong>
                        </div>
                        <div>
                          <span className="text-text-muted">Bỏ qua: </span>
                          <strong className="text-text-muted font-mono">
                            {op.counts.skipped}
                          </strong>
                        </div>
                      </div>

                      {/* Policy / Safety warning for UNKNOWN or FAILED outcome */}
                      {isAmbiguous && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-300 flex items-start gap-2">
                          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-700" />
                          <div>
                            <p className="font-semibold">
                              Cảnh báo chi phí & bảo toàn tài nguyên:
                            </p>
                            <p className="text-text-muted">
                              Trạng thái {op.status} không tự động tái tạo TTS
                              hoặc gọi provider bên ngoài để tránh phát sinh chi
                              phí lặp lại. Hệ thống chỉ cho phép khôi phục qua
                              biên nhận byte đã tồn tại
                              (`FINALIZE_EXISTING_BYTES_ONLY`).
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Recover/Retry Action if permitted */}
                      {canRecover && (
                        <div className="flex justify-end pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={retryingMediaOpId === op.id}
                            onClick={() =>
                              void handleRetryMediaOperation(op.id)
                            }
                            className="h-7 text-xs gap-1 border-amber-500/40 text-amber-900 dark:text-amber-300 hover:bg-amber-500/10"
                          >
                            <RotateCcw className="size-3" />
                            <span>
                              {retryingMediaOpId === op.id
                                ? 'Đang phục hồi…'
                                : 'Thử lại an toàn (Safe Recover)'}
                            </span>
                          </Button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DICTIONARY ENRICHMENT & SAVED ENRICHMENT QUEUE */}
      {activeTab === 'ENTRIES' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border/70 bg-surface/90 p-4 text-xs text-text-muted leading-relaxed">
            <strong className="text-foreground">Làm giàu từ điển:</strong> Thẩm
            định hàng đợi đề xuất từ điển đã lưu (`CANDIDATES_AVAILABLE`) hoặc
            tra cứu đối chiếu độc lập. Mọi quyết định áp dụng vào từ điển đều
            yêu cầu xác thực quyền tác giả nguồn và kiểm tra hạn sử dụng của bản
            đề xuất.
          </div>

          {/* Section 1: Saved Enrichment Proposal Queue (ISSUE-03) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <span>
                  Hàng đợi Đề xuất Từ điển đã lưu (Saved Enrichment Queue)
                </span>
                {savedEnrichmentBatches.length > 0 && (
                  <Badge variant="outline" className="text-xs">
                    {savedEnrichmentBatches.length} đề xuất
                  </Badge>
                )}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadSavedEnrichments()}
                className="text-xs h-7 gap-1"
              >
                <RefreshCw className="size-3" />
                <span>Tải lại</span>
              </Button>
            </div>

            {isLoadingSavedEnrichments ? (
              <Loading>Đang tải hàng đợi đề xuất từ điển…</Loading>
            ) : savedEnrichmentsError ? (
              <Card className="p-4 text-center text-xs text-destructive">
                {savedEnrichmentsError}
              </Card>
            ) : savedEnrichmentBatches.length === 0 ? (
              <Card className="p-4 text-center text-xs text-text-muted border-border/60">
                Không có đề xuất từ điển nào đang chờ duyệt trong hàng đợi
                persisted (`CANDIDATES_AVAILABLE`).
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {savedEnrichmentBatches.map((batch) => {
                  const isExpired = batch.expiresAt
                    ? new Date(batch.expiresAt) <= new Date()
                    : false;

                  return (
                    <Card
                      key={batch.id}
                      className="p-4 rounded-xl border border-border/80 bg-surface/95 space-y-3 flex flex-col justify-between shadow-xs"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground truncate">
                            {batch.id}
                          </span>
                          <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                            {batch.status}
                          </Badge>
                        </div>

                        <div className="text-[11px] text-text-muted space-y-1">
                          <p>
                            Số ứng viên:{' '}
                            <strong>
                              {batch.counts.succeeded || batch.counts.total} ứng
                              viên
                            </strong>
                          </p>
                          {batch.expiresAt && (
                            <p className="flex items-center gap-1">
                              <Clock className="size-3 text-text-muted" />
                              <span>
                                Hết hạn:{' '}
                                {new Date(batch.expiresAt).toLocaleString(
                                  'vi-VN',
                                )}
                              </span>
                              {isExpired && (
                                <Badge
                                  variant="destructive"
                                  className="text-[9px] py-0 px-1"
                                >
                                  Hết hạn
                                </Badge>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-border/50 pt-2 flex items-center justify-between">
                        <span className="text-[10px] text-text-muted italic">
                          Thẩm định đơn lẻ (Single-item)
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void handleOpenSavedEnrichmentDetail(batch.id)
                          }
                          className={`${primaryButton} h-7 text-xs px-2.5`}
                        >
                          <span>Thẩm định đề xuất</span>
                          <ArrowRight className="size-3 ml-1" />
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Live Entries Lookup */}
          <div className="space-y-3 border-t border-border/50 pt-5">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <BookOpen className="size-4 text-primary" />
              <span>
                Tra cứu từ điển độc lập (Live Lookup & Entry Enrichment)
              </span>
            </h3>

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
                        Số nghĩa:{' '}
                        <strong>{entry.senses?.length || 0} nghĩa</strong>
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
        </div>
      )}

      {/* Reject Media Dialog (ISSUE-04) */}
      <Dialog
        open={!!rejectingMedia}
        onOpenChange={(open) => {
          if (!open) {
            setRejectingMedia(null);
            setRejectReason('');
            setRejectError(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <XCircle className="size-5" />
              <span>Từ chối tài nguyên Media</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted">
              Nhập lý do từ chối để thông báo cho người tải lên và lưu vết kiểm
              duyệt vào hệ thống. Lý do là bắt buộc (1 - 500 ký tự).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {rejectingMedia && (
              <div className="rounded-lg bg-muted/40 p-2.5 space-y-1 border border-border/60">
                <p>
                  ID:{' '}
                  <span className="font-mono font-bold">
                    {rejectingMedia.id}
                  </span>
                </p>
                <p>
                  Mô tả: {rejectingMedia.altText || '(Không có alt)'} · Loại:{' '}
                  <strong>{rejectingMedia.type}</strong>
                </p>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="reject-reason-input"
                className="font-semibold text-foreground"
              >
                Lý do từ chối <span className="text-destructive">*</span>
              </label>
              <Textarea
                id="reject-reason-input"
                placeholder="Ví dụ: Hình ảnh vi phạm bản quyền / Phát âm sai ngữ cảnh CEFR / Chất lượng âm thanh không đạt..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                maxLength={500}
                className="text-xs min-h-[90px]"
              />
              <div className="flex justify-between text-[11px] text-text-muted">
                <span>Tối thiểu 1 ký tự</span>
                <span
                  className={
                    rejectReason.length > 500
                      ? 'text-destructive font-bold'
                      : ''
                  }
                >
                  {rejectReason.length}/500 ký tự
                </span>
              </div>
            </div>

            {rejectError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-destructive text-xs">
                {rejectError}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmittingReject}
              onClick={() => setRejectingMedia(null)}
              className="text-xs"
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                isSubmittingReject ||
                rejectReason.trim().length === 0 ||
                rejectReason.trim().length > 500
              }
              onClick={() => void handleSubmitRejectMedia()}
              className="text-xs gap-1.5"
            >
              {isSubmittingReject ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" />
                  <span>Đang xử lý…</span>
                </>
              ) : (
                <>
                  <XCircle className="size-3.5" />
                  <span>Xác nhận từ chối</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Saved Enrichment Suggestion Detail & Decision Dialog (ISSUE-03) */}
      <Dialog
        open={!!activeEnrichmentBatchId}
        onOpenChange={(open) => {
          if (!open) {
            setActiveEnrichmentBatchId(null);
            setEnrichmentDetail(null);
            setEnrichmentDetailError(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Sparkles className="size-5 text-primary" />
              <span>Thẩm định Đề xuất Làm giàu Từ điển</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted">
              Đề xuất được đối soát authoritative từ máy chủ
              (`/admin/enrichments/:id`). Thao tác thẩm định được thực hiện cho
              từng bản ghi riêng biệt.
            </DialogDescription>
          </DialogHeader>

          {isLoadingEnrichmentDetail ? (
            <div className="py-8">
              <Loading>Đang tải chi tiết đề xuất…</Loading>
            </div>
          ) : enrichmentDetailError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
              {enrichmentDetailError}
            </div>
          ) : enrichmentDetail ? (
            <div className="space-y-4 py-2 text-xs">
              {/* Proposal Identity Card */}
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-foreground">
                    ID: {enrichmentDetail.id}
                  </span>
                  <div className="flex gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      Revision: {enrichmentDetail.revision}
                    </Badge>
                    <Badge
                      className={
                        enrichmentDetail.applyAllowed
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[10px]'
                          : 'bg-destructive/15 text-destructive text-[10px]'
                      }
                    >
                      {enrichmentDetail.applyAllowed
                        ? 'Cho phép áp dụng'
                        : 'Khóa áp dụng'}
                    </Badge>
                  </div>
                </div>
                <p className="text-text-muted">
                  Nguồn/Chế độ: <strong>{enrichmentDetail.mode}</strong> · Bản
                  quyền: <strong>{enrichmentDetail.licenseStatus}</strong>
                </p>
                {enrichmentDetail.expiresAt && (
                  <p className="text-text-muted">
                    Hạn thẩm định:{' '}
                    <strong>
                      {new Date(enrichmentDetail.expiresAt).toLocaleString(
                        'vi-VN',
                      )}
                    </strong>
                  </p>
                )}
              </div>

              {/* Candidates list */}
              <div className="space-y-2">
                <h4 className="font-bold text-foreground">
                  Ứng viên đề xuất ({enrichmentDetail.candidates?.length || 0}):
                </h4>
                {enrichmentDetail.candidates?.length === 0 ? (
                  <p className="text-text-muted italic">
                    Không tìm thấy ứng viên đề xuất nào trong bản ghi này.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {enrichmentDetail.candidates?.map((c, idx) => (
                      <div
                        key={c.id || idx}
                        className="rounded-xl border border-border/70 bg-surface/90 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-foreground">
                            {c.headword ||
                              (c.values as Record<string, string> | undefined)
                                ?.headword ||
                              (c.values as Record<string, string> | undefined)
                                ?.definitionEn ||
                              'Ứng viên đề xuất'}
                          </span>
                          {(c.pos ||
                            (c.values as Record<string, string> | undefined)
                              ?.partOfSpeech) && (
                            <Badge variant="outline" className="text-[10px]">
                              {c.pos ||
                                (c.values as Record<string, string> | undefined)
                                  ?.partOfSpeech}
                            </Badge>
                          )}
                        </div>
                        {(c.ipa ||
                          (c.values as Record<string, string> | undefined)
                            ?.ipa) && (
                          <p className="font-mono text-text-muted text-[11px]">
                            IPA:{' '}
                            {c.ipa ||
                              (c.values as Record<string, string> | undefined)
                                ?.ipa}
                          </p>
                        )}
                        {(c.definitionEn ||
                          (c.values as Record<string, string> | undefined)
                            ?.definitionEn) && (
                          <p className="text-foreground">
                            Định nghĩa EN:{' '}
                            {c.definitionEn ||
                              (c.values as Record<string, string> | undefined)
                                ?.definitionEn}
                          </p>
                        )}
                        {Boolean(
                          c.source ||
                          (
                            c.provenance as
                              Record<string, { sourceRef?: string }> | undefined
                          )?.definitionEn?.sourceRef,
                        ) && (
                          <p className="text-text-muted text-[11px]">
                            Nguồn:{' '}
                            {c.source ||
                              (
                                c.provenance as
                                  | Record<string, { sourceRef?: string }>
                                  | undefined
                              )?.definitionEn?.sourceRef}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Compliance & Rights Acknowledgement */}
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                <p className="font-bold text-foreground flex items-center gap-1.5">
                  <Info className="size-4 text-primary" />
                  <span>Xác nhận quyền & tuân thủ</span>
                </p>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmSourceRights}
                    onChange={(e) => setConfirmSourceRights(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Tôi xác nhận nội dung đề xuất tuân thủ đúng quyền tác giả và
                    chính sách giấy phép nguồn dữ liệu (confirmSourceRights).
                  </span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmCefr}
                    onChange={(e) => setConfirmCefr(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Tôi xác nhận cấp độ CEFR phù hợp với chương trình học
                    (confirmCefr).
                  </span>
                </label>
              </div>

              {enrichmentDecisionError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-destructive text-xs">
                  {enrichmentDecisionError}
                </div>
              )}
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={isDecidingEnrichment}
              onClick={() => setActiveEnrichmentBatchId(null)}
              className="text-xs"
            >
              Đóng
            </Button>

            {enrichmentDetail && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isDecidingEnrichment}
                  onClick={() => void handleDecideSavedEnrichment('REJECT')}
                  className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                >
                  <XCircle className="size-3.5 mr-1" />
                  <span>Từ chối</span>
                </Button>
                <Button
                  type="button"
                  disabled={
                    isDecidingEnrichment ||
                    !confirmSourceRights ||
                    !enrichmentDetail.applyAllowed
                  }
                  onClick={() => void handleDecideSavedEnrichment('ACCEPT')}
                  className={`${primaryButton} text-xs gap-1.5`}
                >
                  {isDecidingEnrichment ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Đang xử lý…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-3.5" />
                      <span>Chấp thuận & Áp dụng</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

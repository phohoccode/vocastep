/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  Image as ImageIcon,
  Volume2,
  CheckCircle2,
  CircleAlert,
  AlertTriangle,
  RotateCcw,
  Play,
  Pause,
  ExternalLink,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Check,
  ArrowRight,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton } from '@/components/ui';
import { AdminError } from '../admin-controls';
import { adminApi } from '@/lib/admin-api';
import { adminMediaEnrichmentApi } from '@/lib/admin-media-enrichment-api';
import { topicAutoMediaApi } from '@/lib/topic-auto-media-api';
import type {
  AutoMediaMode,
  AutoMediaPlanResponse,
  AutoMediaRunSummary,
  AutoMediaItem,
  AutoMediaCandidate,
} from '@/lib/topic-auto-media-contracts';
import type { AdminTopic } from '@/lib/admin-types';
import type { MediaEnrichmentCapabilities, TTSCapabilities } from '@/lib/admin-media-enrichment-contracts';
import { ApiClientError } from '@/lib/api-client';

export interface TopicAutoMediaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: AdminTopic;
  onMediaAttached?: () => void | Promise<void>;
}

export function TopicAutoMediaModal({
  open,
  onOpenChange,
  topic,
  onMediaAttached,
}: TopicAutoMediaModalProps) {
  const { session } = useAuth();
  const call = useCallback(
    <T,>(op: (token: string) => Promise<T>) => session.authenticated(op),
    [session],
  );

  // Modal View: 'PLAN' (Kế hoạch) | 'RUN' (Tiến trình) | 'REVIEW' (Kiểm duyệt & Gắn)
  const [view, setView] = useState<'PLAN' | 'RUN' | 'REVIEW'>('PLAN');

  // Plan State
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<unknown>(null);
  const [plan, setPlan] = useState<AutoMediaPlanResponse | null>(null);

  // Capabilities State
  const [capabilities, setCapabilities] = useState<MediaEnrichmentCapabilities | null>(null);
  const [ttsOptions, setTtsOptions] = useState<TTSCapabilities | null>(null);

  // Configuration for Run Start
  const [modeReuse, setModeReuse] = useState(true);
  const [modeImageSearch, setModeImageSearch] = useState(true);
  const [modeTTS, setModeTTS] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState('en-US-Standard-C');
  const [selectedLocale, setSelectedLocale] = useState('en-US');
  const [speakingRate, setSpeakingRate] = useState(1.0);
  const [confirmTTSConsent, setConfirmTTSConsent] = useState(false);

  // Active Run State
  const [startingRun, setStartingRun] = useState(false);
  const [activeRun, setActiveRun] = useState<AutoMediaRunSummary | null>(null);
  const [runError, setRunError] = useState<unknown>(null);
  const [autoProcessing, setAutoProcessing] = useState(false);
  const [processingBatch, setProcessingBatch] = useState(false);

  // Review Queue State
  const [reviewItems, setReviewItems] = useState<AutoMediaItem[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewTotalPages, setReviewTotalPages] = useState(1);
  const [filterType, setFilterType] = useState<'ALL' | 'IMAGE' | 'AUDIO'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'ATTACHED'>('ALL');

  // Action State (approving, attaching, retrying)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [overwriteConfirmItem, setOverwriteConfirmItem] = useState<{
    item: AutoMediaItem;
    candidate: AutoMediaCandidate;
  } | null>(null);
  const [imageLightbox, setImageLightbox] = useState<string | null>(null);

  const isPublished = topic.status === 'PUBLISHED';

  // 1. Load Plan & Capabilities when modal opens
  const loadPlanAndCaps = useCallback(async () => {
    if (!open || !topic.id) return;
    setPlanLoading(true);
    setPlanError(null);
    try {
      const [planData, capsData] = await Promise.all([
        call((token) => topicAutoMediaApi.getPlan(token, topic.id, { page: 1, limit: 20 })),
        call((token) => adminMediaEnrichmentApi.getCapabilities(token)).catch(() => null),
      ]);
      setPlan(planData);
      setCapabilities(capsData);

      // Check if TTS is configured
      if (capsData?.ttsEnabled) {
        call((token) => adminMediaEnrichmentApi.getTTSOptions(token))
          .then((tts) => setTtsOptions(tts))
          .catch(() => null);
      }
    } catch (err) {
      setPlanError(err);
    } finally {
      setPlanLoading(false);
    }
  }, [open, topic.id, call]);

  useEffect(() => {
    if (open) {
      loadPlanAndCaps();
    } else {
      // Reset state on close
      setView('PLAN');
      setActiveRun(null);
      setAutoProcessing(false);
      setRunError(null);
      setReviewError(null);
    }
  }, [open, loadPlanAndCaps]);

  // 2. Start Auto Media Run
  const handleStartRun = async () => {
    if (!plan || startingRun || isPublished) return;

    const modes: AutoMediaMode[] = [];
    if (modeReuse) modes.push('REUSE');
    if (modeImageSearch) modes.push('IMAGE_SEARCH');
    if (modeTTS) modes.push('TTS');

    if (modes.length === 0) {
      setPlanError(new ApiClientError(400, 'NO_MODES_SELECTED', 'Vui lòng chọn ít nhất một phương thức bổ sung media.'));
      return;
    }

    if (modeTTS && !confirmTTSConsent) {
      setPlanError(new ApiClientError(400, 'AUTO_MEDIA_TTS_CONSENT_REQUIRED', 'Bạn cần xác nhận cam kết bản quyền và đồng ý định mức ký tự TTS trước khi bắt đầu.'));
      return;
    }

    setStartingRun(true);
    setPlanError(null);
    try {
      const input = {
        revision: plan.revision,
        modes,
        ...(modeTTS
          ? {
              tts: {
                locale: selectedLocale,
                voice: selectedVoice,
                speakingRate,
                format: 'MP3' as const,
                confirmRights: true as const,
              },
              maxReservedCharacters: 5000,
            }
          : {}),
      };

      const runSummary = await call((token) => topicAutoMediaApi.startRun(token, topic.id, input));
      setActiveRun(runSummary);
      setView('RUN');
      setAutoProcessing(true);
    } catch (err) {
      setPlanError(err);
    } finally {
      setStartingRun(false);
    }
  };

  // 3. Process Next Batch of Items (Loop)
  const processNextBatch = useCallback(async () => {
    if (!activeRun || processingBatch) return;
    setProcessingBatch(true);
    setRunError(null);
    try {
      const res = await call((token) => topicAutoMediaApi.processRun(token, activeRun.id));
      setActiveRun(res.run);

      if (res.remainingPending === 0 || res.run.status === 'SUCCEEDED' || res.run.status === 'PARTIAL_FAILED' || res.run.status === 'FAILED') {
        setAutoProcessing(false);
      }
    } catch (err) {
      setAutoProcessing(false);
      setRunError(err);
    } finally {
      setProcessingBatch(false);
    }
  }, [activeRun, processingBatch, call]);

  // Auto-advance loop when autoProcessing is active
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (autoProcessing && activeRun && activeRun.counts.pending > 0 && !processingBatch) {
      timer = setTimeout(() => {
        processNextBatch();
      }, 500);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [autoProcessing, activeRun, processingBatch, processNextBatch]);

  // 4. Load Review Items for Run
  const loadReviewItems = useCallback(async () => {
    if (!activeRun) return;
    setReviewLoading(true);
    setReviewError(null);
    try {
      const query: { page: number; limit: number; status?: string; type?: string } = {
        page: reviewPage,
        limit: 20,
      };
      if (filterStatus !== 'ALL') query.status = filterStatus;
      if (filterType !== 'ALL') query.type = filterType;

      const res = await call((token) => topicAutoMediaApi.getRunItems(token, activeRun.id, query));
      setReviewItems(res.data);
      setReviewTotalPages(res.meta.totalPages || 1);
    } catch (err) {
      setReviewError(err);
    } finally {
      setReviewLoading(false);
    }
  }, [activeRun, reviewPage, filterStatus, filterType, call]);

  useEffect(() => {
    if (view === 'REVIEW') {
      loadReviewItems();
    }
  }, [view, loadReviewItems]);

  // 5. Approve DRAFT Media
  const handleApproveMedia = async (mediaAssetId: string) => {
    if (!mediaAssetId || actionBusyId) return;
    setActionBusyId(mediaAssetId);
    setReviewError(null);
    try {
      await call((token) => adminApi.approveMedia(token, mediaAssetId));
      await loadReviewItems();
    } catch (err) {
      setReviewError(err);
    } finally {
      setActionBusyId(null);
    }
  };

  // 6. Explicit Attach Media to Target (Sense or Entry)
  const handleAttachMedia = async (
    item: AutoMediaItem,
    candidate: AutoMediaCandidate,
    confirmOverwrite = false,
  ) => {
    if (!activeRun || !candidate.mediaAssetId || actionBusyId) return;

    // Check overwrite safety
    if (item.existingMediaId && !confirmOverwrite) {
      setOverwriteConfirmItem({ item, candidate });
      return;
    }

    setActionBusyId(item.id);
    setReviewError(null);
    try {
      await call((token) =>
        topicAutoMediaApi.attachItem(token, activeRun.id, item.id, {
          mediaAssetId: candidate.mediaAssetId!,
          expectedRevision: item.revision,
          ...(item.existingMediaId ? { expectedExistingMediaId: item.existingMediaId } : {}),
        }),
      );

      setOverwriteConfirmItem(null);
      await loadReviewItems();
      if (onMediaAttached) {
        await onMediaAttached();
      }
    } catch (err) {
      setReviewError(err);
    } finally {
      setActionBusyId(null);
    }
  };

  // 7. Retry Item
  const handleRetryItem = async (itemId: string) => {
    if (!activeRun || actionBusyId) return;
    setActionBusyId(itemId);
    setReviewError(null);
    try {
      await call((token) => topicAutoMediaApi.retryItem(token, activeRun.id, itemId));
      await loadReviewItems();
    } catch (err) {
      setReviewError(err);
    } finally {
      setActionBusyId(null);
    }
  };

  // Provider statuses
  const isWikimediaConfigured = useMemo(() => {
    return Boolean(
      capabilities?.imageEnabled &&
        capabilities?.imageProviders?.some(
          (prov) => prov.id === 'WIKIMEDIA' && prov.status === 'ENABLED',
        ),
    );
  }, [capabilities]);

  const isTTSConfigured = useMemo(() => {
    return Boolean(capabilities?.ttsEnabled);
  }, [capabilities]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full sm:max-w-4xl md:max-w-5xl lg:max-w-6xl max-h-[92vh] overflow-y-auto p-6 sm:p-8">
        <DialogHeader className="border-b border-border/50 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Sparkles className="size-5" aria-hidden />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                  Tự động bổ sung Media cho Chủ đề
                </DialogTitle>
                <DialogDescription className="text-xs text-text-muted mt-0.5">
                  Chủ đề: <span className="font-semibold text-foreground">{topic.title}</span> ({topic.cefrLevel}) · ID: {topic.id}
                </DialogDescription>
              </div>
            </div>

            {/* Stepper Navigation */}
            <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/40 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setView('PLAN')}
                className={`px-3 py-1 rounded-md transition-all ${
                  view === 'PLAN' ? 'bg-surface text-primary shadow-xs' : 'text-text-muted hover:text-foreground'
                }`}
              >
                1. Kế hoạch & Dự toán
              </button>
              <button
                type="button"
                disabled={!activeRun}
                onClick={() => setView('RUN')}
                className={`px-3 py-1 rounded-md transition-all ${
                  view === 'RUN'
                    ? 'bg-surface text-primary shadow-xs'
                    : !activeRun
                      ? 'opacity-40 cursor-not-allowed text-text-muted'
                      : 'text-text-muted hover:text-foreground'
                }`}
              >
                2. Tiến trình xử lý
              </button>
              <button
                type="button"
                disabled={!activeRun}
                onClick={() => setView('REVIEW')}
                className={`px-3 py-1 rounded-md transition-all ${
                  view === 'REVIEW'
                    ? 'bg-surface text-primary shadow-xs'
                    : !activeRun
                      ? 'opacity-40 cursor-not-allowed text-text-muted'
                      : 'text-text-muted hover:text-foreground'
                }`}
              >
                3. Kiểm duyệt & Gắn
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Warning if topic is PUBLISHED */}
        {isPublished && (
          <div className="rounded-xl border border-amber-300 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5 my-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="size-4 text-amber-600 shrink-0" aria-hidden />
              <span>Chủ đề đang ở trạng thái ĐÃ XUẤT BẢN (PUBLISHED)</span>
            </div>
            <p className="leading-relaxed">
              Theo chính sách hệ thống, không thể tự động bổ sung hoặc thay đổi media khi chủ đề đang xuất bản cho học viên.
              Vui lòng quay lại màn hình chủ đề và nhấn <strong>&quot;Gỡ xuất bản&quot;</strong> về DRAFT trước khi thực hiện.
            </p>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 1: PLAN & COVERAGE BREAKDOWN */}
        {/* ========================================================================= */}
        {view === 'PLAN' && (
          <div className="space-y-6 pt-3">
            {planLoading ? (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="mx-auto size-8 animate-spin text-primary" aria-hidden />
                <p className="text-sm font-medium text-text-muted">Đang phân tích độ phủ media và kiểm tra tài nguyên có sẵn...</p>
              </div>
            ) : planError ? (
              <div className="space-y-4">
                <AdminError error={planError} />
                <Button type="button" variant="outline" onClick={loadPlanAndCaps} className="gap-2 text-xs">
                  <RefreshCw className="size-3.5" aria-hidden />
                  <span>Thử lại kiểm tra</span>
                </Button>
              </div>
            ) : plan ? (
              <>
                {/* 1. Metric Coverage Cards */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-foreground flex items-center justify-between">
                    <span>Độ phủ Media thực tế</span>
                    <span className="font-mono text-xs font-normal text-text-muted">Bản sửa đổi (Revision): {plan.revision.slice(0, 12)}...</span>
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Card className="p-3.5 rounded-xl border border-border/80 bg-surface space-y-1">
                      <span className="text-[11px] font-medium text-text-muted">Tổng số nghĩa (Senses)</span>
                      <div className="text-xl font-bold font-mono text-foreground">{plan.counts.linkedSenses}</div>
                      <p className="text-[10px] text-text-muted">Ảnh gắn theo từng nghĩa</p>
                    </Card>

                    <Card className="p-3.5 rounded-xl border border-border/80 bg-surface space-y-1">
                      <span className="text-[11px] font-medium text-text-muted">Từ vựng riêng biệt</span>
                      <div className="text-xl font-bold font-mono text-foreground">{plan.counts.distinctEntries}</div>
                      <p className="text-[10px] text-text-muted">Audio gắn theo từng từ</p>
                    </Card>

                    <Card className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 space-y-1">
                      <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">Nghĩa thiếu Ảnh</span>
                      <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-400">{plan.counts.missingImage}</div>
                      <p className="text-[10px] text-text-muted">Cần tìm ảnh minh họa</p>
                    </Card>

                    <Card className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 space-y-1">
                      <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">Từ thiếu Audio</span>
                      <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-400">{plan.counts.missingAudio}</div>
                      <p className="text-[10px] text-text-muted">Cần tạo phát âm TTS</p>
                    </Card>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs flex items-center justify-between">
                      <span className="text-emerald-800 dark:text-emerald-300 font-medium">Có sẵn trong Media Library:</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {plan.counts.reusableImage} ảnh / {plan.counts.reusableAudio} audio
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg border border-border bg-muted/30 text-xs flex items-center justify-between">
                      <span className="text-text-muted">Đang chờ duyệt (DRAFT):</span>
                      <span className="font-mono font-semibold text-foreground">{plan.counts.needsReview}</span>
                    </div>

                    <div className="p-2.5 rounded-lg border border-border bg-muted/30 text-xs flex items-center justify-between">
                      <span className="text-text-muted">Bị chặn bản quyền:</span>
                      <span className="font-mono font-semibold text-destructive">{plan.counts.blocked}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Provider Readiness Indicators */}
                <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-foreground flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" aria-hidden />
                    <span>Trạng thái dịch vụ backend & Giấy phép</span>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-300/80 bg-emerald-50/60 dark:bg-emerald-950/30 p-2.5">
                      <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden />
                      <div>
                        <div className="font-semibold text-emerald-900 dark:text-emerald-200">Media Library</div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Sẵn sàng tái sử dụng</div>
                      </div>
                    </div>

                    <div className={`flex items-center gap-2 rounded-lg border p-2.5 ${
                      isWikimediaConfigured
                        ? 'border-emerald-300/80 bg-emerald-50/60 dark:bg-emerald-950/30'
                        : 'border-border bg-muted/40'
                    }`}>
                      {isWikimediaConfigured ? (
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden />
                      ) : (
                        <CircleAlert className="size-4 text-amber-600 shrink-0" aria-hidden />
                      )}
                      <div>
                        <div className="font-semibold text-foreground">Wikimedia Commons</div>
                        <div className="text-[11px] text-text-muted">
                          {isWikimediaConfigured ? 'Sẵn sàng tìm ảnh có bản quyền' : 'Chưa cấu hình API'}
                        </div>
                      </div>
                    </div>

                    <div className={`flex items-center gap-2 rounded-lg border p-2.5 ${
                      isTTSConfigured
                        ? 'border-emerald-300/80 bg-emerald-50/60 dark:bg-emerald-950/30'
                        : 'border-amber-200 bg-amber-50/40 dark:bg-amber-950/20'
                    }`}>
                      {isTTSConfigured ? (
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0" aria-hidden />
                      ) : (
                        <CircleAlert className="size-4 text-amber-600 shrink-0" aria-hidden />
                      )}
                      <div>
                        <div className="font-semibold text-foreground">Google Cloud TTS</div>
                        <div className="text-[11px] text-text-muted">
                          {isTTSConfigured ? 'Sẵn sàng tổng hợp giọng nói' : 'Chưa cấu hình API máy chủ'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Configuration & Scope Selection */}
                <div className="rounded-xl border border-border/80 bg-surface p-5 space-y-4">
                  <h4 className="text-sm font-bold text-foreground">Cấu hình phạm vi tự động bổ sung</h4>

                  <div className="space-y-3 text-xs">
                    {/* Mode 1: REUSE */}
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-border hover:bg-muted/30 cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={modeReuse}
                        onChange={(e) => setModeReuse(e.target.checked)}
                        className="mt-0.5 size-4 rounded border-border text-primary focus:ring-primary"
                      />
                      <div className="space-y-0.5">
                        <span className="font-semibold text-foreground">
                          1. Tái sử dụng từ Media Library (Ưu tiên số 1 - REUSE)
                        </span>
                        <p className="text-text-muted">
                          Tự động rà soát kho Media Library và đề xuất các tệp ảnh và phát âm đã có sẵn để gắn vào từ vựng tương ứng.
                        </p>
                      </div>
                    </label>

                    {/* Mode 2: IMAGE SEARCH */}
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-border hover:bg-muted/30 cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={modeImageSearch}
                        onChange={(e) => setModeImageSearch(e.target.checked)}
                        className="mt-0.5 size-4 rounded border-border text-primary focus:ring-primary"
                      />
                      <div className="space-y-0.5">
                        <span className="font-semibold text-foreground">
                          2. Tìm kiếm ảnh minh họa theo từng nghĩa (WIKIMEDIA - Image per Sense)
                        </span>
                        <p className="text-text-muted">
                          Truy vấn các ứng viên ảnh có giấy phép Creative Commons hợp lệ từ Wikimedia Commons cho các nghĩa chưa có ảnh.
                        </p>
                      </div>
                    </label>

                    {/* Mode 3: TTS */}
                    <div className="space-y-3">
                      <label className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                        !isTTSConfigured
                          ? 'border-border/60 bg-muted/20 opacity-70 cursor-not-allowed'
                          : 'border-border hover:bg-muted/30 cursor-pointer'
                      }`}>
                        <input
                          type="checkbox"
                          disabled={!isTTSConfigured}
                          checked={modeTTS && isTTSConfigured}
                          onChange={(e) => setModeTTS(e.target.checked)}
                          className="mt-0.5 size-4 rounded border-border text-primary focus:ring-primary"
                        />
                        <div className="space-y-0.5 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              3. Tạo giọng đọc phát âm cho từ thiếu audio (GOOGLE_TTS - Audio per Entry)
                            </span>
                            {!isTTSConfigured && (
                              <Badge variant="outline" className="text-[10px] text-amber-700 border-amber-300">
                                Chưa cấu hình
                              </Badge>
                            )}
                          </div>
                          <p className="text-text-muted">
                            Tổng hợp giọng phát âm chuẩn cho các từ vựng chưa có audio (deduplicated theo Entry; 1 từ chỉ tạo 1 audio).
                          </p>
                        </div>
                      </label>

                      {/* TTS Options if active */}
                      {modeTTS && isTTSConfigured && (
                        <div className="ml-7 rounded-xl border border-border/80 bg-muted/30 p-4 space-y-3.5">
                          <div className="grid sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <Label htmlFor="tts-locale" className="text-[11px] font-semibold text-text-muted">Ngôn ngữ / Vùng</Label>
                              <NativeSelect
                                id="tts-locale"
                                value={selectedLocale}
                                onChange={(e) => setSelectedLocale(e.target.value)}
                                className="h-8.5 text-xs bg-surface"
                              >
                                <option value="en-US">Tiếng Anh Mỹ (en-US)</option>
                                <option value="en-GB">Tiếng Anh Anh (en-GB)</option>
                              </NativeSelect>
                            </div>

                            <div className="space-y-1">
                              <Label htmlFor="tts-voice" className="text-[11px] font-semibold text-text-muted">Giọng đọc</Label>
                              <NativeSelect
                                id="tts-voice"
                                value={selectedVoice}
                                onChange={(e) => setSelectedVoice(e.target.value)}
                                className="h-8.5 text-xs bg-surface"
                              >
                                {ttsOptions?.voices && ttsOptions.voices.length > 0 ? (
                                  ttsOptions.voices
                                    .filter((v) => v.locale === selectedLocale)
                                    .map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.name}
                                      </option>
                                    ))
                                ) : (
                                  <>
                                    <option value="en-US-Standard-C">en-US-Standard-C (Nữ)</option>
                                    <option value="en-US-Standard-D">en-US-Standard-D (Nam)</option>
                                    <option value="en-GB-Standard-A">en-GB-Standard-A (Nữ)</option>
                                  </>
                                )}
                              </NativeSelect>
                            </div>

                            <div className="space-y-1">
                              <Label htmlFor="tts-rate" className="text-[11px] font-semibold text-text-muted">Tốc độ phát</Label>
                              <NativeSelect
                                id="tts-rate"
                                value={String(speakingRate)}
                                onChange={(e) => setSpeakingRate(Number(e.target.value))}
                                className="h-8.5 text-xs bg-surface"
                              >
                                <option value="1.0">Chuẩn (1.0x)</option>
                                <option value="0.9">Chậm nhẹ (0.9x)</option>
                                <option value="0.8">Rõ từng âm (0.8x)</option>
                              </NativeSelect>
                            </div>
                          </div>

                          {/* Character Budget Notice & Consent */}
                          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-primary">Dự toán hạn mức ký tự:</span>
                              <span className="font-mono font-bold text-foreground">~{plan.counts.missingAudio * 15} ký tự (tối đa 5,000)</span>
                            </div>
                            <label className="flex items-start gap-2 pt-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={confirmTTSConsent}
                                onChange={(e) => setConfirmTTSConsent(e.target.checked)}
                                className="mt-0.5 size-3.5 rounded border-border text-primary focus:ring-primary"
                              />
                              <span className="text-[11px] text-text-muted leading-relaxed">
                                Tôi cam kết sử dụng TTS cho mục đích biên tập nội dung học tập và xác nhận định mức ký tự dự toán.
                              </span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4. Action Buttons */}
                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className={secondaryButton}>
                    Đóng
                  </Button>

                  <Button
                    type="button"
                    disabled={startingRun || isPublished}
                    onClick={handleStartRun}
                    className={`${primaryButton} gap-2 font-bold px-5 shadow-xs`}
                  >
                    {startingRun ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : (
                      <Sparkles className="size-4" aria-hidden />
                    )}
                    <span>Bắt đầu chuẩn bị đề xuất</span>
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: RUN PROGRESS & LIVE EXECUTION */}
        {/* ========================================================================= */}
        {view === 'RUN' && activeRun && (
          <div className="space-y-6 pt-3">
            {/* Status Header */}
            <div className="rounded-2xl border border-border/80 bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-muted">Mã tiến trình (Run ID):</span>
                    <span className="font-mono text-xs font-bold text-foreground">{activeRun.id}</span>
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Khởi tạo lúc: {new Date(activeRun.createdAt).toLocaleTimeString()} · Chế độ:{' '}
                    <span className="font-semibold text-foreground">{activeRun.modes.join(', ')}</span>
                  </div>
                </div>

                <Badge
                  variant={
                    activeRun.status === 'SUCCEEDED'
                      ? 'default'
                      : activeRun.status === 'RUNNING' || activeRun.status === 'PENDING'
                        ? 'secondary'
                        : 'destructive'
                  }
                  className={`text-xs font-semibold px-2.5 py-1 ${
                    activeRun.status === 'SUCCEEDED'
                      ? 'bg-emerald-500/15 text-emerald-700 border-emerald-300'
                      : activeRun.status === 'RUNNING'
                        ? 'bg-primary/15 text-primary border-primary/30 animate-pulse'
                        : ''
                  }`}
                >
                  {activeRun.status === 'SUCCEEDED'
                    ? 'Hoàn thành đề xuất'
                    : activeRun.status === 'RUNNING'
                      ? 'Đang xử lý...'
                      : activeRun.status === 'PARTIAL_FAILED'
                        ? 'Hoàn thành một phần'
                        : activeRun.status === 'FAILED'
                          ? 'Thất bại'
                          : 'Đang chuẩn bị'}
                </Badge>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-text-muted">Tiến độ tìm kiếm & đề xuất:</span>
                  <span className="font-mono text-foreground">
                    {activeRun.counts.processed} / {activeRun.counts.total} mục ({Math.round(
                      activeRun.counts.total > 0
                        ? (activeRun.counts.processed / activeRun.counts.total) * 100
                        : 0,
                    )}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{
                      width: `${
                        activeRun.counts.total > 0
                          ? (activeRun.counts.processed / activeRun.counts.total) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Counters Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs text-center">
                <div className="p-2.5 rounded-xl border border-border bg-muted/30 space-y-0.5">
                  <div className="text-[11px] text-text-muted">Thành công</div>
                  <div className="font-mono text-base font-bold text-emerald-600">{activeRun.counts.succeeded}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-border bg-muted/30 space-y-0.5">
                  <div className="text-[11px] text-text-muted">Đang chờ</div>
                  <div className="font-mono text-base font-bold text-amber-600">{activeRun.counts.pending}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-border bg-muted/30 space-y-0.5">
                  <div className="text-[11px] text-text-muted">Thất bại</div>
                  <div className="font-mono text-base font-bold text-destructive">{activeRun.counts.failed}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-border bg-muted/30 space-y-0.5">
                  <div className="text-[11px] text-text-muted">Bỏ qua</div>
                  <div className="font-mono text-base font-bold text-text-muted">{activeRun.counts.skipped}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-border bg-muted/30 space-y-0.5">
                  <div className="text-[11px] text-text-muted">Đã gắn</div>
                  <div className="font-mono text-base font-bold text-primary">{activeRun.counts.attached}</div>
                </div>
              </div>

              {/* Loop Controls */}
              {activeRun.counts.pending > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-primary/30 bg-primary/5 text-xs">
                  <div className="flex items-center gap-2">
                    {processingBatch ? (
                      <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
                    ) : autoProcessing ? (
                      <span className="size-2.5 rounded-full bg-primary animate-ping" />
                    ) : (
                      <Info className="size-4 text-primary" aria-hidden />
                    )}
                    <span className="font-semibold text-foreground">
                      {processingBatch
                        ? 'Đang xử lý gói 5 mục tiếp theo...'
                        : autoProcessing
                          ? 'Tiến trình đang tự động thực thi tuần tự...'
                          : 'Tiến trình đang tạm dừng.'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAutoProcessing(!autoProcessing)}
                      className="gap-1.5 text-xs font-semibold h-8"
                    >
                      {autoProcessing ? (
                        <>
                          <Pause className="size-3.5" aria-hidden />
                          <span>Tạm dừng</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5" aria-hidden />
                          <span>Tiếp tục tự động</span>
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={processingBatch}
                      onClick={processNextBatch}
                      className={`${primaryButton} gap-1.5 text-xs font-semibold h-8`}
                    >
                      <RotateCcw className={`size-3.5 ${processingBatch ? 'animate-spin' : ''}`} aria-hidden />
                      <span>Xử lý 5 mục</span>
                    </Button>
                  </div>
                </div>
              )}

              {Boolean(runError) && <AdminError error={runError} />}
            </div>

            {/* Transition to Review Queue */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setView('PLAN')} className={secondaryButton}>
                <ChevronLeft className="size-4" aria-hidden />
                <span>Xem lại kế hoạch</span>
              </Button>

              <Button
                type="button"
                onClick={() => setView('REVIEW')}
                className={`${primaryButton} gap-2 font-bold px-5 shadow-xs`}
              >
                <span>Mở hàng đợi kiểm duyệt & Gắn ({activeRun.counts.succeeded} mục)</span>
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3: CANDIDATE REVIEW & EXPLICIT ATTACH */}
        {/* ========================================================================= */}
        {view === 'REVIEW' && activeRun && (
          <div className="space-y-5 pt-3">
            {/* Filter and Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setView('RUN')}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                  <span>Tiến trình</span>
                </Button>
                <span className="text-xs font-semibold text-foreground">
                  Danh sách ứng viên cần Admin duyệt & gắn có chủ đích
                </span>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-2">
                <NativeSelect
                  value={filterType}
                  onChange={(e) => {
                    setFilterType(e.target.value as 'ALL' | 'IMAGE' | 'AUDIO');
                    setReviewPage(1);
                  }}
                  className="h-8 text-xs bg-surface"
                >
                  <option value="ALL">Tất cả loại (Ảnh & Audio)</option>
                  <option value="IMAGE">Chỉ Ảnh (Sense)</option>
                  <option value="AUDIO">Chỉ Audio (Entry)</option>
                </NativeSelect>

                <NativeSelect
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(
                      e.target.value as
                        | 'ALL'
                        | 'PENDING'
                        | 'SUCCEEDED'
                        | 'FAILED'
                        | 'ATTACHED',
                    );
                    setReviewPage(1);
                  }}
                  className="h-8 text-xs bg-surface"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="SUCCEEDED">Có ứng viên</option>
                  <option value="ATTACHED">Đã gắn vào từ</option>
                  <option value="FAILED">Thất bại</option>
                </NativeSelect>
              </div>
            </div>

            {Boolean(reviewError) && <AdminError error={reviewError} />}

            {/* Items List */}
            {reviewLoading ? (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="mx-auto size-7 animate-spin text-primary" aria-hidden />
                <p className="text-xs font-medium text-text-muted">Đang tải danh sách đề xuất...</p>
              </div>
            ) : reviewItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/80 p-10 text-center space-y-2">
                <Info className="mx-auto size-7 text-text-muted" aria-hidden />
                <p className="text-sm font-semibold text-foreground">Không có mục nào phù hợp bộ lọc.</p>
                <p className="text-xs text-text-muted">Hãy thử chọn lại trạng thái hoặc quay lại bước Tiến trình để xử lý thêm.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviewItems.map((item) => {
                  const isImage = item.type === 'IMAGE';
                  const isAudio = item.type === 'AUDIO';
                  const isAttached = item.status === 'ATTACHED';

                  return (
                    <Card
                      key={item.id}
                      className={`p-4 rounded-xl border transition-all space-y-3 ${
                        isAttached
                          ? 'border-emerald-300/80 bg-emerald-50/20 dark:bg-emerald-950/10'
                          : 'border-border/80 bg-surface'
                      }`}
                    >
                      {/* Target Header */}
                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/40 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                            isImage
                              ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                              : 'bg-purple-500/10 text-purple-700 dark:text-purple-300'
                          }`}>
                            {isImage ? <ImageIcon className="size-3" aria-hidden /> : <Volume2 className="size-3" aria-hidden />}
                            {isImage ? 'ẢNH (SENSE)' : 'AUDIO (ENTRY)'}
                          </span>

                          <span className="font-bold text-sm text-foreground">
                            {item.headword}
                          </span>
                          {item.meaningVi && (
                            <span className="text-xs text-primary font-medium">
                              — {item.meaningVi}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-text-muted">
                            Mục tiêu: {item.targetId}
                          </span>
                          {isAttached && (
                            <Badge variant="default" className="bg-emerald-600 text-white text-[10px] gap-1">
                              <Check className="size-3" aria-hidden />
                              <span>Đã gắn</span>
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Existing Media Notice if present */}
                      {item.existingMediaId && !isAttached && (
                        <div className="flex items-center justify-between p-2 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px]">
                          <span>Mục này hiện đã có media gắn sẵn ({item.existingMediaId}). Gắn mới sẽ yêu cầu xác nhận ghi đè.</span>
                          {item.existingMediaUrl && (
                            <a
                              href={item.existingMediaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold underline flex items-center gap-0.5"
                            >
                              <span>Xem media cũ</span>
                              <ExternalLink className="size-3" aria-hidden />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Candidates List */}
                      {item.candidates.length === 0 ? (
                        <div className="p-3 rounded-lg border border-dashed border-border/70 text-center text-xs text-text-muted">
                          {item.status === 'FAILED'
                            ? `Thất bại khi tìm ứng viên: ${item.errorMessage || 'Không tìm thấy kết quả phù hợp'}`
                            : 'Chưa có ứng viên được đề xuất cho mục này.'}
                          {item.status === 'FAILED' && (
                            <div className="pt-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={actionBusyId === item.id}
                                onClick={() => handleRetryItem(item.id)}
                                className="h-7 text-xs gap-1"
                              >
                                <RotateCcw className="size-3" aria-hidden />
                                <span>Thử lại</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <span className="text-[11px] font-semibold text-text-muted">
                            Ứng viên đề xuất ({item.candidates.length}):
                          </span>

                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {item.candidates.map((cand, idx) => {
                              const isApproved = cand.reviewStatus === 'APPROVED';
                              const isDraft = cand.reviewStatus === 'DRAFT';
                              const isBlocked = cand.rightsStatus === 'BLOCKED';

                              return (
                                <div
                                  key={idx}
                                  className={`p-3 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                                    isBlocked
                                      ? 'border-destructive/30 bg-destructive/5'
                                      : isApproved
                                        ? 'border-emerald-300 bg-emerald-50/30 dark:bg-emerald-950/10'
                                        : 'border-border bg-muted/20'
                                  }`}
                                >
                                  {/* Candidate Header & Provider Badge */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <Badge
                                        variant="outline"
                                        className={`text-[10px] font-semibold ${
                                          cand.provider === 'LIBRARY'
                                            ? 'text-emerald-700 border-emerald-300 bg-emerald-50'
                                            : cand.provider === 'GOOGLE_TTS'
                                              ? 'text-purple-700 border-purple-300 bg-purple-50'
                                              : 'text-blue-700 border-blue-300 bg-blue-50'
                                        }`}
                                      >
                                        {cand.provider === 'LIBRARY'
                                          ? 'Media Library (Tái sử dụng)'
                                          : cand.provider === 'GOOGLE_TTS'
                                            ? 'Google TTS'
                                            : 'Wikimedia Commons'}
                                      </Badge>

                                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        isApproved
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                          : isDraft
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                            : 'bg-muted text-text-muted'
                                      }`}>
                                        {isApproved ? 'ĐÃ DUYỆT' : isDraft ? 'CHỜ DUYỆT (DRAFT)' : cand.reviewStatus || 'CHƯA NHẬP'}
                                      </span>
                                    </div>

                                    {/* Preview: Image vs Audio */}
                                    {isImage && cand.previewUrl && (
                                      <div className="relative group rounded-lg overflow-hidden border border-border/80 bg-black/5 aspect-video flex items-center justify-center">
                                        <img
                                          src={cand.previewUrl}
                                          alt={cand.attribution || item.headword}
                                          className="object-cover w-full h-full max-h-32"
                                          onError={(e) => {
                                            (e.target as HTMLElement).style.display = 'none';
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setImageLightbox(cand.previewUrl || null)}
                                          className="absolute bottom-1.5 right-1.5 bg-black/70 hover:bg-black text-white p-1 rounded-md text-[10px] flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity"
                                        >
                                          <span>Phóng to</span>
                                        </button>
                                      </div>
                                    )}

                                    {isAudio && cand.previewUrl && (
                                      <div className="pt-1">
                                        <audio
                                          controls
                                          preload="metadata"
                                          src={cand.previewUrl}
                                          className="w-full h-8"
                                        />
                                      </div>
                                    )}

                                    {/* Attribution & Rights Info */}
                                    <div className="text-[11px] text-text-muted space-y-0.5 pt-1">
                                      {cand.license && (
                                        <div className="truncate">
                                          Giấy phép: <span className="font-semibold text-foreground">{cand.license}</span>
                                        </div>
                                      )}
                                      {cand.attribution && (
                                        <div className="truncate" title={cand.attribution}>
                                          Ghi công: <span className="italic">{cand.attribution}</span>
                                        </div>
                                      )}
                                      {cand.rightsStatus && (
                                        <div className="flex items-center gap-1 font-semibold">
                                          <span>Quyền:</span>
                                          <span className={isBlocked ? 'text-destructive font-bold' : 'text-foreground'}>
                                            {cand.rightsStatus}
                                          </span>
                                        </div>
                                      )}
                                      {cand.restrictions && cand.restrictions.length > 0 && (
                                        <p className="text-[10px] text-destructive leading-tight">
                                          Giới hạn: {cand.restrictions.join(', ')}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Actions for this candidate */}
                                  <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                                    {/* Approve button if DRAFT */}
                                    {isDraft && cand.mediaAssetId && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={actionBusyId === cand.mediaAssetId}
                                        onClick={() => handleApproveMedia(cand.mediaAssetId!)}
                                        className="h-7 text-xs font-semibold gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                      >
                                        {actionBusyId === cand.mediaAssetId ? (
                                          <Loader2 className="size-3 animate-spin" aria-hidden />
                                        ) : (
                                          <Check className="size-3" aria-hidden />
                                        )}
                                        <span>Duyệt asset</span>
                                      </Button>
                                    )}

                                    {/* Attach button: only allowed when APPROVED */}
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={!isApproved || isBlocked || actionBusyId === item.id || isAttached}
                                      onClick={() => handleAttachMedia(item, cand)}
                                      className={`h-7 text-xs font-semibold gap-1 ml-auto ${
                                        isAttached
                                          ? 'bg-muted text-text-muted cursor-default'
                                          : isApproved && !isBlocked
                                            ? `${primaryButton} shadow-2xs`
                                            : 'opacity-50 cursor-not-allowed'
                                      }`}
                                      title={
                                        isBlocked
                                          ? 'Ứng viên bị chặn bản quyền'
                                          : !isApproved
                                            ? 'Cần duyệt media DRAFT trước khi gắn'
                                            : 'Gắn media đã duyệt vào từ/nghĩa'
                                      }
                                    >
                                      {actionBusyId === item.id ? (
                                        <Loader2 className="size-3 animate-spin" aria-hidden />
                                      ) : isAttached ? (
                                        <Check className="size-3" aria-hidden />
                                      ) : (
                                        <ArrowRight className="size-3" aria-hidden />
                                      )}
                                      <span>{isAttached ? 'Đã gắn' : 'Gắn vào mục'}</span>
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}

                {/* Pagination */}
                {reviewTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={reviewPage <= 1 || reviewLoading}
                      onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                      className="h-8 text-xs"
                    >
                      Trang trước
                    </Button>
                    <span className="text-xs text-text-muted">
                      Trang {reviewPage} / {reviewTotalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={reviewPage >= reviewTotalPages || reviewLoading}
                      onClick={() => setReviewPage((p) => Math.min(reviewTotalPages, p + 1))}
                      className="h-8 text-xs"
                    >
                      Trang sau
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* OVERWRITE CONFIRMATION DIALOG */}
        {/* ========================================================================= */}
        {overwriteConfirmItem && (
          <Dialog open={true} onOpenChange={() => setOverwriteConfirmItem(null)}>
            <DialogContent className="max-w-md p-6 space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-bold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="size-5 shrink-0" aria-hidden />
                  <span>Xác nhận ghi đè Media cũ</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-text-muted">
                  Mục từ &quot;<strong>{overwriteConfirmItem.item.headword}</strong>&quot; hiện đã được liên kết với media{' '}
                  <span className="font-mono text-foreground font-semibold">{overwriteConfirmItem.item.existingMediaId}</span>.
                </DialogDescription>
              </DialogHeader>

              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 space-y-1 leading-relaxed">
                <p>
                  Thao tác này sẽ thay thế tệp media hiện tại bằng ứng viên mới đã duyệt (
                  <span className="font-mono font-semibold">{overwriteConfirmItem.candidate.mediaAssetId}</span>).
                </p>
                <p className="text-[11px] text-text-muted">
                  Tệp media cũ vẫn được lưu trong kho Media Library và không bị xóa khỏi hệ thống.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOverwriteConfirmItem(null)}
                  className="h-8 text-xs"
                >
                  Hủy bỏ
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    handleAttachMedia(overwriteConfirmItem.item, overwriteConfirmItem.candidate, true)
                  }
                  className={`${primaryButton} h-8 text-xs font-semibold`}
                >
                  Xác nhận ghi đè
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* ========================================================================= */}
        {/* IMAGE LIGHTBOX MODAL */}
        {/* ========================================================================= */}
        {imageLightbox && (
          <Dialog open={true} onOpenChange={() => setImageLightbox(null)}>
            <DialogContent className="max-w-3xl p-4 bg-black/95 border-none">
              <div className="relative flex items-center justify-center min-h-[300px] max-h-[80vh]">
                <img
                  src={imageLightbox}
                  alt="Ảnh xem trước đầy đủ"
                  className="max-h-[75vh] max-w-full object-contain rounded-lg"
                />
              </div>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  );
}

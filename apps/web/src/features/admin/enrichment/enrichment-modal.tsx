'use client';

import { useCallback, useId, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Search,
  Sparkles,
  RefreshCw,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  Clock,
  BookOpen,
  Target,
  Layers,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import type { AdminEntry } from '@/lib/admin-types';
import type { CefrCode } from '@/lib/types';
import { adminEnrichmentApi } from '@/lib/admin-enrichment-api';
import type {
  EnrichmentCandidate,
  EnrichmentFieldSelection,
  EnrichmentFieldValues,
  EnrichmentLookupResult,
} from '@/lib/admin-enrichment-contracts';
import { ApiClientError } from '@/lib/api-client';
import {
  primaryButton,
  secondaryButton,
  Loading,
  EmptyState,
} from '@/components/ui';
import { EnrichmentCandidateCard } from './enrichment-candidate-card';
import { EnrichmentComparisonView } from './enrichment-comparison-view';
import {
  EnrichmentOverwriteDialog,
  type OverwriteFieldSummary,
} from './enrichment-overwrite-dialog';

export type EnrichmentLifecycleState =
  | 'IDLE'
  | 'FETCHING'
  | 'CANDIDATES_AVAILABLE'
  | 'NO_MATCH'
  | 'POLICY_BLOCKED'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'ERROR'
  | 'APPLYING'
  | 'SUCCESS'
  | 'CONFLICT';

interface EnrichmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AdminEntry;
  initialSenseId?: string;
  onSuccess?: () => void;
}

export function EnrichmentModal({
  open,
  onOpenChange,
  entry,
  initialSenseId,
  onSuccess,
}: EnrichmentModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <EnrichmentDialogContent
          entry={entry}
          initialSenseId={initialSenseId}
          onClose={() => onOpenChange(false)}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}

interface EnrichmentDialogContentProps {
  entry: AdminEntry;
  initialSenseId?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

function EnrichmentDialogContent({
  entry,
  initialSenseId,
  onClose,
  onSuccess,
}: EnrichmentDialogContentProps) {
  const { session } = useAuth();
  const searchInputId = useId();

  // Target sense selection
  const [selectedSenseId, setSelectedSenseId] = useState<string | undefined>(
    initialSenseId ?? entry.senses?.[0]?.id,
  );

  const activeSense = useMemo(() => {
    return entry.senses?.find((s) => s.id === selectedSenseId);
  }, [entry.senses, selectedSenseId]);

  // Search query & provider filter
  const [query, setQuery] = useState(entry.headword);
  const [providerFilter, setProviderFilter] = useState('');

  // Lifecycle states
  const [lifecycle, setLifecycle] = useState<EnrichmentLifecycleState>('IDLE');
  const [lookupResult, setLookupResult] =
    useState<EnrichmentLookupResult | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Field selection and customized values
  const [selectedFields, setSelectedFields] =
    useState<EnrichmentFieldSelection>({
      headword: true,
      ipa: true,
      partOfSpeech: true,
      definitionEn: true,
      meaningVi: false, // Default unchecked to avoid overwriting Vietnamese translation with empty
      exampleSentence: true,
      exampleTranslationVi: false,
      cefrLevel: true,
    });

  const [editedValues, setEditedValues] = useState<EnrichmentFieldValues>({});

  // Overwrite confirmation modal
  const [overwriteOpen, setOverwriteOpen] = useState(false);
  const [overwrites, setOverwrites] = useState<OverwriteFieldSummary[]>([]);

  // Selected candidate object
  const selectedCandidate = useMemo(() => {
    return (
      lookupResult?.candidates.find(
        (c) => c.candidateId === selectedCandidateId,
      ) ?? null
    );
  }, [lookupResult, selectedCandidateId]);

  // Synchronize candidate selection into editedValues
  const applyCandidateToForm = useCallback(
    (cand: EnrichmentCandidate) => {
      setSelectedCandidateId(cand.candidateId);
      setEditedValues({
        headword: cand.headword,
        ipa: cand.ipa,
        partOfSpeech: cand.partOfSpeech,
        definitionEn: cand.definitionEn,
        meaningVi: cand.meaningVi ?? activeSense?.meaningVi ?? '',
        exampleSentence: cand.exampleSentence,
        exampleTranslationVi:
          cand.exampleTranslationVi ?? activeSense?.exampleTranslationVi ?? '',
        cefrLevel: (cand.cefrSuggestion.level !== 'UNKNOWN'
          ? cand.cefrSuggestion.level
          : (activeSense?.cefrLevel ?? 'A1')) as CefrCode,
      });

      setSelectedFields({
        headword: Boolean(cand.headword && cand.headword !== entry.headword),
        ipa: Boolean(cand.ipa),
        partOfSpeech: Boolean(cand.partOfSpeech),
        definitionEn: Boolean(cand.definitionEn),
        meaningVi: Boolean(cand.meaningVi), // Only checked if candidate actually supplies a Vietnamese translation
        exampleSentence: Boolean(cand.exampleSentence),
        exampleTranslationVi: Boolean(cand.exampleTranslationVi),
        cefrLevel: cand.cefrSuggestion.level !== 'UNKNOWN',
      });
    },
    [activeSense, entry.headword],
  );

  // Search handler
  const handleSearch = useCallback(
    async (targetQuery?: string | React.FormEvent) => {
      if (
        targetQuery &&
        typeof targetQuery === 'object' &&
        'preventDefault' in targetQuery
      ) {
        targetQuery.preventDefault();
      }
      const raw = typeof targetQuery === 'string' ? targetQuery : query;
      const trimmed = raw.trim();
      if (!trimmed) return;

      setLifecycle('FETCHING');
      setErrorMessage(null);
      setLookupResult(null);
      setSelectedCandidateId(null);

      try {
        const result = await session.authenticated((token) =>
          adminEnrichmentApi.lookup(token, {
            headword: trimmed,
            entryId: entry.id,
            senseId: selectedSenseId,
            provider: providerFilter || undefined,
          }),
        );

        setLookupResult(result);

        if (!result.candidates || result.candidates.length === 0) {
          setLifecycle('NO_MATCH');
        } else {
          setLifecycle('CANDIDATES_AVAILABLE');
          // Automatically select first candidate
          applyCandidateToForm(result.candidates[0]);
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 429) {
            setLifecycle('RATE_LIMIT');
            setErrorMessage(
              '429 — Vượt quá tần suất tra cứu từ điển. Vui lòng thử lại sau giây lát.',
            );
          } else if (err.status === 408 || err.status === 504) {
            setLifecycle('TIMEOUT');
            setErrorMessage('Hết thời gian chờ phản hồi từ nguồn từ điển.');
          } else if (
            err.code === 'PROVIDER_NOT_APPROVED' ||
            err.status === 403
          ) {
            setLifecycle('POLICY_BLOCKED');
            setErrorMessage(
              'Nguồn dữ liệu bị chặn theo chính sách kiểm soát bản quyền.',
            );
          } else {
            setLifecycle('ERROR');
            setErrorMessage(err.message || 'Lỗi tra cứu từ điển.');
          }
        } else {
          setLifecycle('ERROR');
          setErrorMessage('Không thể kết nối tới dịch vụ tra cứu.');
        }
      }
    },
    [
      query,
      session,
      entry.id,
      selectedSenseId,
      providerFilter,
      applyCandidateToForm,
    ],
  );

  // Toggle field selection
  const handleToggleField = (field: keyof EnrichmentFieldSelection) => {
    setSelectedFields((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  };

  // Change edited value
  const handleChangeValue = (
    field: keyof EnrichmentFieldValues,
    value: string | null,
  ) => {
    setEditedValues((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Check if target is published
  const isPublished =
    entry.status === 'PUBLISHED' || activeSense?.status === 'PUBLISHED';

  // License approval check
  const isCandidateApproved =
    selectedCandidate?.provenance.licenseStatus === 'APPROVED' ||
    selectedCandidate?.provenance.licenseStatus === 'APPROVED_TEST_ONLY';

  // Perform apply execution
  const executeApply = async () => {
    if (!selectedCandidate) return;

    setLifecycle('APPLYING');
    setErrorMessage(null);

    try {
      await session.authenticated((token) =>
        adminEnrichmentApi.apply(token, {
          entryId: entry.id,
          senseId: selectedSenseId,
          candidateId: selectedCandidate.candidateId,
          provider: selectedCandidate.provenance.provider,
          suggestionId: lookupResult?.suggestionId,
          revision: lookupResult?.revision,
          targetHash: lookupResult?.targetHash,
          selectedFields,
          appliedValues: editedValues,
          overwriteFields: overwrites.map((o) => o.field),
          idempotencyKey: `enrich_${entry.id}_${selectedCandidate.candidateId}_${Date.now()}`,
        }),
      );

      setLifecycle('SUCCESS');
      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setLifecycle('CONFLICT');
        setErrorMessage(
          'Xung đột phiên bản (Revision Conflict): Bản ghi đã được người khác chỉnh sửa trên máy chủ. Vui lòng tải lại dữ liệu.',
        );
      } else {
        setLifecycle('ERROR');
        setErrorMessage(
          'Lỗi khi áp dụng dữ liệu. Hệ thống không ghi nhận thành công giả. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại.',
        );
      }
    }
  };

  // Click handler for Apply button
  const handleApplyClick = () => {
    if (!selectedCandidate) return;

    // Build overwrite list for existing non-empty fields
    const overwriteList: OverwriteFieldSummary[] = [];

    if (
      selectedFields.headword &&
      entry.headword &&
      editedValues.headword &&
      entry.headword !== editedValues.headword
    ) {
      overwriteList.push({
        field: 'headword',
        label: 'Từ vựng (Headword)',
        oldValue: entry.headword,
        newValue: editedValues.headword,
      });
    }

    if (
      selectedFields.ipa &&
      entry.ipa &&
      editedValues.ipa &&
      entry.ipa !== editedValues.ipa
    ) {
      overwriteList.push({
        field: 'ipa',
        label: 'Phiên âm (IPA)',
        oldValue: entry.ipa,
        newValue: editedValues.ipa,
      });
    }

    if (activeSense) {
      if (
        selectedFields.partOfSpeech &&
        activeSense.partOfSpeech &&
        editedValues.partOfSpeech &&
        activeSense.partOfSpeech !== editedValues.partOfSpeech
      ) {
        overwriteList.push({
          field: 'partOfSpeech',
          label: 'Từ loại',
          oldValue: activeSense.partOfSpeech,
          newValue: editedValues.partOfSpeech,
        });
      }

      if (
        selectedFields.definitionEn &&
        activeSense.definitionEn &&
        editedValues.definitionEn &&
        activeSense.definitionEn !== editedValues.definitionEn
      ) {
        overwriteList.push({
          field: 'definitionEn',
          label: 'Định nghĩa tiếng Anh',
          oldValue: activeSense.definitionEn,
          newValue: editedValues.definitionEn,
        });
      }

      if (
        selectedFields.meaningVi &&
        activeSense.meaningVi &&
        editedValues.meaningVi &&
        activeSense.meaningVi !== editedValues.meaningVi
      ) {
        overwriteList.push({
          field: 'meaningVi',
          label: 'Nghĩa tiếng Việt',
          oldValue: activeSense.meaningVi,
          newValue: editedValues.meaningVi,
        });
      }

      if (
        selectedFields.exampleSentence &&
        activeSense.exampleSentence &&
        editedValues.exampleSentence &&
        activeSense.exampleSentence !== editedValues.exampleSentence
      ) {
        overwriteList.push({
          field: 'exampleSentence',
          label: 'Ví dụ tiếng Anh',
          oldValue: activeSense.exampleSentence,
          newValue: editedValues.exampleSentence,
        });
      }

      if (
        selectedFields.cefrLevel &&
        activeSense.cefrLevel &&
        editedValues.cefrLevel &&
        activeSense.cefrLevel !== editedValues.cefrLevel
      ) {
        overwriteList.push({
          field: 'cefrLevel',
          label: 'Cấp độ CEFR',
          oldValue: activeSense.cefrLevel,
          newValue: editedValues.cefrLevel,
        });
      }
    }

    if (overwriteList.length > 0) {
      setOverwrites(overwriteList);
      setOverwriteOpen(true);
    } else {
      void executeApply();
    }
  };

  // Reject proposal handler
  const handleReject = async () => {
    if (!selectedCandidate) return;
    try {
      await session.authenticated((token) =>
        adminEnrichmentApi.reject(token, {
          entryId: entry.id,
          senseId: selectedSenseId,
          candidateId: selectedCandidate.candidateId,
          provider: selectedCandidate.provenance.provider,
          suggestionId: lookupResult?.suggestionId,
          revision: lookupResult?.revision,
          targetHash: lookupResult?.targetHash,
        }),
      );
      // Remove candidate from view
      if (lookupResult) {
        const remaining = lookupResult.candidates.filter(
          (c) => c.candidateId !== selectedCandidate.candidateId,
        );
        setLookupResult({
          ...lookupResult,
          candidates: remaining,
          totalMatches: remaining.length,
        });
        if (remaining.length > 0) {
          applyCandidateToForm(remaining[0]);
        } else {
          setLifecycle('NO_MATCH');
        }
      }
    } catch {
      // Non-fatal, keep local state
    }
  };

  const hasAnyFieldSelected = Object.values(selectedFields).some(Boolean);

  return (
    <>
      <DialogContent
        className="sm:max-w-5xl md:max-w-5xl lg:max-w-6xl w-full max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-3xl border border-border/80 bg-background shadow-2xl transition-all duration-200"
        style={{ maxWidth: 'min(95vw, 1180px)', width: '100%' }}
      >
        {/* Header Section */}
        <div className="border-b border-border/60 bg-gradient-to-b from-surface via-surface/95 to-surface/90 p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-primary/5 text-primary border border-primary/20 shadow-xs shrink-0">
                <Sparkles className="size-6" aria-hidden />
              </span>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                  <span>Làm giàu từ điển & Đề xuất CEFR</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-text-muted mt-0.5 leading-relaxed">
                  Tra cứu candidate từ các nguồn từ điển, so sánh từng nghĩa,
                  kiểm tra bản quyền và cập nhật vào bản nháp.
                </DialogDescription>
              </div>
            </div>

            {/* Target Entry Chip */}
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-muted/60 border border-border/60 px-3 py-1.5 text-xs">
              <span className="font-semibold text-text-muted">Từ vựng:</span>
              <span className="font-bold text-foreground font-mono">
                {entry.headword}
              </span>
              {entry.ipa && (
                <span className="text-text-muted font-mono text-[11px]">
                  {entry.ipa}
                </span>
              )}
              <span className="text-border">|</span>
              <span className="text-[11px] font-mono text-text-muted">
                ID: {entry.id}
              </span>
            </div>
          </div>

          {/* Target Sense Bar */}
          {entry.senses && entry.senses.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 border border-border/60 px-3.5 py-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="flex size-5 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Target className="size-3" aria-hidden />
                </span>
                <span className="font-bold uppercase tracking-wider text-text-muted text-[11px]">
                  Nghĩa đích:
                </span>
                <span className="font-semibold text-foreground">
                  {activeSense?.meaningVi
                    ? `“${activeSense.meaningVi}”`
                    : 'Chưa có nghĩa Việt'}
                </span>
                {activeSense?.cefrLevel && (
                  <span className="rounded-md bg-primary/10 border border-primary/20 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                    {activeSense.cefrLevel}
                  </span>
                )}
                {activeSense?.partOfSpeech && (
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] uppercase text-text-muted">
                    {activeSense.partOfSpeech}
                  </span>
                )}
              </div>

              {entry.senses.length > 1 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sense-switch-select"
                    className="text-[11px] text-text-muted font-medium"
                  >
                    Đổi nghĩa đích:
                  </label>
                  <NativeSelect
                    id="sense-switch-select"
                    value={selectedSenseId ?? ''}
                    onChange={(e) => setSelectedSenseId(e.target.value)}
                    className="h-7 text-xs font-medium rounded-lg border-border/80 bg-surface/90 py-0 pl-2 pr-6 shadow-2xs"
                  >
                    {entry.senses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.meaningVi} ({s.cefrLevel})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>
          )}

          {/* Publication Warning */}
          {isPublished && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden />
              <p>
                <strong>Nội dung đang ở trạng thái PUBLISHED:</strong> Để bảo vệ
                quy trình kiểm duyệt và không làm ảnh hưởng đến học viên, bạn
                phải gỡ xuất bản chủ đề/từ này về DRAFT trước khi ghi đè dữ
                liệu.
              </p>
            </div>
          )}

          {/* Unified Command Search Bar */}
          <form
            onSubmit={handleSearch}
            className="rounded-2xl border border-border/80 bg-surface/90 p-1.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-2 transition-all focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10"
          >
            {/* Input Query */}
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted"
                aria-hidden
              />
              <label htmlFor={searchInputId} className="sr-only">
                Từ khóa tra cứu
              </label>
              <Input
                id={searchInputId}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nhập từ vựng tiếng Anh (VD: bank, apple, banana)..."
                className="pl-9 pr-8 h-10 border-0 bg-transparent shadow-none focus-visible:ring-0 text-sm font-medium"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 size-5 rounded-full flex items-center justify-center text-text-muted hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  title="Xóa từ khóa"
                >
                  <X className="size-3" />
                  <span className="sr-only">Xóa</span>
                </button>
              )}
            </div>

            {/* Separator */}
            <div className="hidden md:block h-6 w-px bg-border/60" />

            {/* Source Provider Selector */}
            <div className="md:w-60 flex items-center gap-2 px-2 py-1 md:py-0">
              <BookOpen
                className="size-4 text-text-muted shrink-0"
                aria-hidden
              />
              <NativeSelect
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="h-9 border-0 bg-transparent text-xs font-medium shadow-none focus-visible:ring-0 w-full"
              >
                <option value="">Tất cả nguồn đã duyệt</option>
                <option value="SYNTHETIC_OFFLINE">
                  Synthetic Offline (Nội bộ)
                </option>
                <option value="FREE_DICTIONARY">
                  Free Dictionary (Bản quyền chưa xác minh)
                </option>
                <option value="OXFORD_DICTIONARY">
                  Oxford (Yêu cầu hợp đồng)
                </option>
              </NativeSelect>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={lifecycle === 'FETCHING' || !query.trim()}
              className="h-10 px-5 gap-2 rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm transition-all active:scale-[0.98] shrink-0 cursor-pointer"
            >
              {lifecycle === 'FETCHING' ? (
                <>
                  <RefreshCw className="size-4 motion-safe:animate-spin" />
                  <span>Đang tra cứu…</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-4" />
                  <span>Tra cứu bổ sung</span>
                </>
              )}
            </Button>
          </form>
        </div>

        {/* Modal Body: Scrollable */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6 min-h-[350px]">
          {lifecycle === 'IDLE' && (
            <div className="rounded-3xl border border-border/70 bg-gradient-to-b from-primary/5 via-surface/40 to-surface/90 p-8 md:p-12 text-center space-y-6">
              <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-primary/10 border border-primary/20 text-primary shadow-xs ring-8 ring-primary/5">
                <BookOpen className="size-8" aria-hidden />
              </div>

              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-lg font-bold text-foreground tracking-tight">
                  Sẵn sàng tra cứu dữ liệu bổ sung cho &ldquo;
                  {query || entry.headword}&rdquo;
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Nhấn nút &ldquo;Tra cứu bổ sung&rdquo; để tìm các đề xuất định
                  nghĩa, phiên âm, từ loại và gợi ý cấp độ CEFR từ kho từ điển đã
                  thẩm định.
                </p>
              </div>

              {/* Quick Suggestion Chips */}
              <div className="pt-2 border-t border-border/50 max-w-lg mx-auto space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Gợi ý tra nhanh (Synthetic Lexicon):
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {[
                    { word: 'bank', note: 'Đa nghĩa & POS' },
                    { word: 'apple', note: 'Từ vựng A1' },
                    { word: 'serendipity', note: 'Cấp độ C2' },
                    { word: 'ephemeral', note: 'Heuristic CEFR' },
                  ].map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => {
                        setQuery(item.word);
                        handleSearch(item.word);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-all active:scale-95 shadow-2xs cursor-pointer"
                    >
                      <span className="font-semibold">{item.word}</span>
                      <span className="text-[10px] text-text-muted">
                        ({item.note})
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Core Feature Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 max-w-2xl mx-auto text-left">
                <div className="rounded-xl border border-border/50 bg-surface/80 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ShieldCheck className="size-3.5 text-emerald-600" />
                    <span>Bản quyền kiểm định</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    Tự động khóa áp dụng đối với nguồn chưa xác minh bản quyền.
                  </p>
                </div>
                <div className="rounded-xl border border-border/50 bg-surface/80 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Target className="size-3.5 text-primary" />
                    <span>Chính xác theo sense</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    Gán định nghĩa và cấp độ CEFR riêng biệt cho từng nghĩa đích.
                  </p>
                </div>
                <div className="rounded-xl border border-border/50 bg-surface/80 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Layers className="size-3.5 text-amber-600" />
                    <span>So sánh chi tiết</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    Đối soát hai cột DB vs Đề xuất và xác nhận khi ghi đè dữ
                    liệu.
                  </p>
                </div>
              </div>
            </div>
          )}

          {lifecycle === 'FETCHING' && (
            <Loading>
              Đang liên hệ kho dữ liệu từ điển và đối soát bản quyền…
            </Loading>
          )}

          {lifecycle === 'NO_MATCH' && (
            <EmptyState>
              <p className="font-semibold text-foreground">
                Không tìm thấy dữ liệu phù hợp cho từ &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-text-muted mt-1">
                Hãy thử kiểm tra lại chính tả hoặc tìm kiếm từ gốc (lemma).
              </p>
            </EmptyState>
          )}

          {lifecycle === 'POLICY_BLOCKED' && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-center space-y-3">
              <ShieldAlert
                className="size-10 text-destructive mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-destructive">
                Nguồn dữ liệu bị chặn do chính sách bản quyền
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage ??
                  'Theo tài liệu STAGE4_SOURCE_LICENSE_DECISIONS, nguồn này chưa có giấy phép hợp lệ để trích xuất và hiển thị dữ liệu.'}
              </p>
            </div>
          )}

          {lifecycle === 'RATE_LIMIT' && (
            <div className="rounded-2xl border border-amber-300 bg-amber-500/10 p-6 text-center space-y-3">
              <Clock
                className="size-10 text-amber-700 dark:text-amber-400 mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-foreground">
                Quá giới hạn tần suất yêu cầu (429)
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              <Button
                className={secondaryButton}
                onClick={() => handleSearch()}
              >
                Thử lại sau 5 giây
              </Button>
            </div>
          )}

          {lifecycle === 'TIMEOUT' && (
            <div className="rounded-2xl border border-border bg-surface p-6 text-center space-y-3">
              <RefreshCw
                className="size-10 text-text-muted mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-foreground">
                Hết thời gian chờ phản hồi
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              <Button
                className={secondaryButton}
                onClick={() => handleSearch()}
              >
                Thử lại
              </Button>
            </div>
          )}

          {lifecycle === 'CONFLICT' && (
            <div className="rounded-2xl border border-amber-400 bg-amber-500/10 p-6 text-center space-y-3">
              <AlertTriangle
                className="size-10 text-amber-700 mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-foreground">
                Xung đột cập nhật (409 Conflict)
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              <Button
                className={primaryButton}
                onClick={() => {
                  if (onSuccess) onSuccess();
                  onClose();
                }}
              >
                Tải lại trang để đồng bộ
              </Button>
            </div>
          )}

          {lifecycle === 'ERROR' && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-center space-y-3">
              <XCircle
                className="size-10 text-destructive mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-destructive">
                Đã xảy ra lỗi
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              <Button
                className={secondaryButton}
                onClick={() => handleSearch()}
              >
                Thử lại
              </Button>
            </div>
          )}

          {lifecycle === 'SUCCESS' && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-500/10 p-8 text-center space-y-3">
              <CheckCircle2
                className="size-12 text-emerald-600 mx-auto"
                aria-hidden
              />
              <h4 className="text-lg font-bold text-foreground">
                Cập nhật thành công vào bản nháp!
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                Các trường nội dung đã chọn đã được cập nhật thành công vào bản
                nháp trong cơ sở dữ liệu.
              </p>
              <div className="pt-2">
                <Button className={primaryButton} onClick={onClose}>
                  Hoàn tất & Đóng
                </Button>
              </div>
            </div>
          )}

          {(lifecycle === 'CANDIDATES_AVAILABLE' || lifecycle === 'APPLYING') &&
            lookupResult && (
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Left Column: Candidate List */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                      Danh sách đề xuất ({lookupResult.candidates.length} nghĩa)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {lookupResult.candidates.map((cand) => (
                      <EnrichmentCandidateCard
                        key={cand.candidateId}
                        candidate={cand}
                        isSelected={cand.candidateId === selectedCandidateId}
                        onSelect={applyCandidateToForm}
                      />
                    ))}
                  </div>
                </div>

                {/* Right Column: Comparison & Editing Form */}
                <div className="space-y-4 lg:col-span-7">
                  {selectedCandidate ? (
                    <EnrichmentComparisonView
                      entry={entry}
                      sense={activeSense}
                      candidate={selectedCandidate}
                      selectedFields={selectedFields}
                      onToggleField={handleToggleField}
                      editedValues={editedValues}
                      onChangeValue={handleChangeValue}
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-border p-6 text-center text-text-muted text-xs">
                      Chọn một đề xuất ở cột bên trái để xem so sánh chi tiết.
                    </div>
                  )}
                </div>
              </div>
            )}
        </div>

        {/* Footer Action Bar */}
        <DialogFooter className="border-t border-border/60 bg-surface/95 backdrop-blur-md p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            {selectedCandidate && !isCandidateApproved && (
              <span className="text-destructive font-semibold flex items-center gap-1.5 rounded-lg bg-destructive/10 px-2.5 py-1 border border-destructive/20">
                <ShieldAlert className="size-4" aria-hidden />
                <span>
                  Giấy phép nguồn chưa được duyệt — Nút áp dụng bị khóa
                </span>
              </span>
            )}
            {selectedCandidate && isCandidateApproved && !isPublished && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 border border-emerald-500/20">
                <ShieldCheck className="size-4" aria-hidden />
                <span>Sẵn sàng áp dụng vào bản nháp</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {selectedCandidate && (
              <Button
                type="button"
                variant="outline"
                onClick={handleReject}
                disabled={lifecycle === 'APPLYING'}
                className="h-9 px-3.5 text-xs font-semibold rounded-xl border-border/80 hover:bg-muted/60 transition-colors cursor-pointer"
              >
                Từ chối đề xuất
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={lifecycle === 'APPLYING'}
              className="h-9 px-4 text-xs font-semibold rounded-xl border-border/80 hover:bg-muted/60 transition-colors cursor-pointer"
            >
              Đóng
            </Button>

            {selectedCandidate && (
              <Button
                type="button"
                onClick={handleApplyClick}
                disabled={
                  lifecycle === 'APPLYING' ||
                  !isCandidateApproved ||
                  isPublished ||
                  !hasAnyFieldSelected
                }
                className="h-9 px-4 text-xs font-semibold gap-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                title={
                  !isCandidateApproved
                    ? 'Nguồn chưa có giấy phép hợp lệ'
                    : isPublished
                      ? 'Cần gỡ xuất bản về DRAFT trước khi cập nhật'
                      : !hasAnyFieldSelected
                        ? 'Vui lòng chọn ít nhất một trường để áp dụng'
                        : 'Áp dụng các trường đã chọn vào bản nháp'
                }
              >
                {lifecycle === 'APPLYING' ? (
                  <>
                    <RefreshCw className="size-3.5 motion-safe:animate-spin" />
                    <span>Đang lưu…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    <span>Áp dụng vào bản nháp</span>
                  </>
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>

      {/* Overwrite Confirmation Dialog */}
      <EnrichmentOverwriteDialog
        open={overwriteOpen}
        onOpenChange={setOverwriteOpen}
        overwrites={overwrites}
        providerName={selectedCandidate?.provenance.providerName ?? ''}
        onConfirm={() => {
          setOverwriteOpen(false);
          void executeApply();
        }}
        busy={lifecycle === 'APPLYING'}
      />
    </>
  );
}

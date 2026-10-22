'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
  Server,
  KeyRound,
  Globe2,
  FolderTree,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import type { AdminEntry, AdminTopic } from '@/lib/admin-types';
import type { CefrCode } from '@/lib/types';
import {
  adminEnrichmentApi,
  getProviderErrorGuidance,
  type ProviderErrorGuidance,
} from '@/lib/admin-enrichment-api';
import type {
  EnrichmentCandidate,
  EnrichmentFieldSelection,
  EnrichmentFieldValues,
  EnrichmentLookupResult,
  EnrichmentCapabilities,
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
import { ProviderStatusPanel } from './provider-status-panel';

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
  topicId?: string;
  initialSenseId?: string;
  onSuccess?: () => void;
}

export function EnrichmentModal({
  open,
  onOpenChange,
  entry,
  topicId,
  initialSenseId,
  onSuccess,
}: EnrichmentModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <EnrichmentDialogContent
          entry={entry}
          topicId={topicId}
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
  topicId?: string;
  initialSenseId?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

function EnrichmentDialogContent({
  entry,
  topicId,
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

  // Target topic selection & resolution
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(
    topicId,
  );
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [isTopicsLoading, setIsTopicsLoading] = useState(true);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [topicSearchTerm, setTopicSearchTerm] = useState('');
  const [fallbackSelectedTopic, setFallbackSelectedTopic] = useState<AdminTopic | null>(null);

  const activeSense = useMemo(() => {
    return entry.senses?.find((s) => s.id === selectedSenseId);
  }, [entry.senses, selectedSenseId]);

  // Search query & provider filter
  const [query, setQuery] = useState(entry.headword);
  const [providerFilter, setProviderFilter] = useState('');

  // Provider capabilities & governance status
  const [capabilities, setCapabilities] =
    useState<EnrichmentCapabilities | null>(null);
  const [isCapabilitiesLoading, setIsCapabilitiesLoading] = useState(false);
  const [showProviderPanel, setShowProviderPanel] = useState(false);

  // Lifecycle states
  const [lifecycle, setLifecycle] = useState<EnrichmentLifecycleState>('IDLE');
  const [lookupResult, setLookupResult] =
    useState<EnrichmentLookupResult | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorGuidance, setErrorGuidance] =
    useState<ProviderErrorGuidance | null>(null);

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

  // Topic selection prompt modal when applying from topicless lookup
  const [topicPromptOpen, setTopicPromptOpen] = useState(false);
  const [promptTopicId, setPromptTopicId] = useState<string>('');

  // Fullscreen modal toggle state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Fetch capabilities on mount and manual refresh
  const fetchCapabilities = useCallback(async () => {
    setIsCapabilitiesLoading(true);
    try {
      const caps = await session.authenticated((token) =>
        adminEnrichmentApi.capabilities(token),
      );
      setCapabilities(caps);
    } catch {
      // Safe offline fallback is handled inside adminEnrichmentApi.capabilities
    } finally {
      setIsCapabilitiesLoading(false);
    }
  }, [session]);

  useEffect(() => {
    let cancelled = false;
    void session
      .authenticated((token) => adminEnrichmentApi.capabilities(token))
      .then((caps) => {
        if (!cancelled) {
          setCapabilities(caps);
        }
      })
      .catch(() => {
        // Handled gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Fetch editorial topics safely across pages respecting backend max limit (50)
  const loadTopics = useCallback(
    async () => {
      setIsTopicsLoading(true);
      setTopicsError(null);
      try {
        const res = await session.authenticated((token) =>
          adminApi.allTopics(token),
        );
        setTopics(res.data);
        if (topicId) {
          setSelectedTopicId((prev) => prev ?? topicId);
          // If the given topicId is not in the loaded topics list, fetch it directly
          if (!res.data.some((t) => t.id === topicId)) {
            void session
              .authenticated((token) => adminApi.topic(token, topicId))
              .then((direct) => setFallbackSelectedTopic(direct.data))
              .catch(() => {});
          }
        }
      } catch (err: unknown) {
        const errorMsg =
          err instanceof ApiClientError
            ? err.message ||
              (err.status === 400
                ? 'Yêu cầu không hợp lệ (mã 400)'
                : 'Lỗi tải danh sách chủ đề')
            : 'Không thể kết nối máy chủ để tải danh sách chủ đề.';
        setTopicsError(errorMsg);
      } finally {
        setIsTopicsLoading(false);
      }
    },
    [session, topicId],
  );

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  // Server-side topic search with debounce when searching across full catalog
  useEffect(() => {
    const trimmed = topicSearchTerm.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      void session
        .authenticated((token) =>
          adminApi.topics(token, { search: trimmed, limit: 50 }),
        )
        .then((res) => {
          if (!cancelled && res.data.length > 0) {
            setTopics((prev) => {
              const map = new Map(prev.map((t) => [t.id, t]));
              for (const t of res.data) {
                map.set(t.id, t);
              }
              return Array.from(map.values());
            });
          }
        })
        .catch(() => {});
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [session, topicSearchTerm]);

  // Client-side quick filter combined with server-searched items
  const filteredTopics = useMemo(() => {
    const q = topicSearchTerm.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q)) ||
        t.cefrLevel.toLowerCase().includes(q),
    );
  }, [topics, topicSearchTerm]);

  // Selected topic object (preserves fallback topic if not in main list)
  const selectedTopic = useMemo(() => {
    return (
      topics.find((t) => t.id === selectedTopicId) ??
      fallbackSelectedTopic ??
      null
    );
  }, [topics, selectedTopicId, fallbackSelectedTopic]);

  // Target sense change handler (resets stale results)
  const handleSenseChange = useCallback((newSenseId: string) => {
    setSelectedSenseId(newSenseId);
    setLookupResult(null);
    setSelectedCandidateId(null);
    setErrorMessage(null);
    setErrorGuidance(null);
    setLifecycle('IDLE');
  }, []);

  // Target topic change handler (does NOT wipe out candidate results)
  const handleTopicChange = useCallback((newTopicId: string) => {
    setSelectedTopicId(newTopicId || undefined);
    setErrorMessage(null);
  }, []);

  // Selected candidate object
  const selectedCandidate = useMemo(() => {
    return (
      lookupResult?.candidates.find(
        (c) => c.candidateId === selectedCandidateId,
      ) ?? null
    );
  }, [lookupResult, selectedCandidateId]);

  // Selected provider capability
  const selectedProviderCap = useMemo(() => {
    if (!providerFilter) return null;
    return capabilities?.providers.find((p) => p.id === providerFilter) ?? null;
  }, [capabilities, providerFilter]);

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

      // 1. Target Sense validation
      if (!selectedSenseId) {
        setErrorMessage('Vui lòng chọn nghĩa mục tiêu trước khi tra cứu.');
        setLifecycle('ERROR');
        return;
      }

      // 2. Query validation
      if (!query.trim()) {
        return;
      }

      // 3. If selected provider is explicitly blocked from lookup, prevent sending request
      if (selectedProviderCap && !selectedProviderCap.lookupAllowed) {
        const guidance = getProviderErrorGuidance(
          selectedProviderCap.reasonCode,
          selectedProviderCap.id,
          selectedProviderCap.reasonText,
        );
        setErrorGuidance(guidance);
        setLifecycle('POLICY_BLOCKED');
        setErrorMessage(guidance.message);
        return;
      }

      setLifecycle('FETCHING');
      setErrorMessage(null);
      setErrorGuidance(null);
      setLookupResult(null);
      setSelectedCandidateId(null);

      try {
        const result = await session.authenticated((token) =>
          adminEnrichmentApi.lookup(token, {
            headword: query.trim() || entry.headword,
            topicId: selectedTopicId || undefined,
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
      } catch (err: unknown) {
        const errObj =
          err && typeof err === 'object'
            ? (err as Record<string, unknown>)
            : null;
        const errCode =
          typeof errObj?.code === 'string' ? errObj.code : undefined;
        const status = err instanceof ApiClientError ? err.status : undefined;
        const rawMsg =
          err instanceof Error
            ? err.message
            : typeof errObj?.message === 'string'
              ? errObj.message
              : undefined;

        const effectiveCode = errCode || (status ? String(status) : undefined);
        const guidance = getProviderErrorGuidance(
          effectiveCode,
          providerFilter || 'FREE_DICTIONARY',
          rawMsg,
        );
        setErrorGuidance(guidance);

        if (status === 429 || errCode === 'RATE_LIMITED') {
          setLifecycle('RATE_LIMIT');
          setErrorMessage(guidance.message);
        } else if (
          status === 408 ||
          status === 504 ||
          errCode === 'UPSTREAM_UNAVAILABLE'
        ) {
          setLifecycle('TIMEOUT');
          setErrorMessage(guidance.message);
        } else if (
          status === 403 ||
          errCode === 'PROVIDER_NOT_APPROVED' ||
          errCode === 'LICENSE_NOT_APPROVED' ||
          errCode === 'MISSING_CREDENTIALS' ||
          errCode === 'LIVE_LOOKUP_DISABLED' ||
          errCode === 'FEATURE_DISABLED'
        ) {
          setLifecycle('POLICY_BLOCKED');
          setErrorMessage(guidance.message);
        } else if (errCode === 'NO_MATCH') {
          setLifecycle('NO_MATCH');
        } else {
          setLifecycle('ERROR');
          setErrorMessage(guidance.message);
        }
      }
    },
    [
      query,
      entry.headword,
      entry.id,
      session,
      selectedTopicId,
      selectedSenseId,
      providerFilter,
      selectedProviderCap,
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

  // License approval check (Checks both candidate license and provider capability applyAllowed)
  const isCandidateApproved = useMemo(() => {
    if (!selectedCandidate) return false;
    const isApprovedLicense =
      selectedCandidate.provenance.licenseStatus === 'APPROVED' ||
      selectedCandidate.provenance.licenseStatus === 'APPROVED_TEST_ONLY';

    // If candidate came from live provider, verify applyAllowed flag
    if (selectedCandidate.isLive) {
      const pCap = capabilities?.providers.find(
        (p) => p.id === selectedCandidate.provenance.provider,
      );
      if (pCap && !pCap.applyAllowed) {
        return false;
      }
    }

    return isApprovedLicense;
  }, [selectedCandidate, capabilities]);

  // Perform apply execution
  const executeApply = async (targetTopicIdOverride?: string) => {
    const effectiveTopicId = targetTopicIdOverride || selectedTopicId;
    if (!selectedCandidate || !isCandidateApproved || !effectiveTopicId) return;

    setLifecycle('APPLYING');
    setErrorMessage(null);

    try {
      let durableSuggestionId = lookupResult?.suggestionId;
      let durableRevision = lookupResult?.revision;
      let durableTargetHash = lookupResult?.targetHash;

      // If the lookup was transient (topicless), create a durable proposal reservation first
      if (!durableSuggestionId || lookupResult?.isTransient) {
        const durableResult = await session.authenticated((token) =>
          adminEnrichmentApi.lookup(token, {
            headword: query.trim() || entry.headword,
            topicId: effectiveTopicId,
            entryId: entry.id,
            senseId: selectedSenseId,
            provider: selectedCandidate.provenance.provider,
          }),
        );
        durableSuggestionId = durableResult.suggestionId;
        durableRevision = durableResult.revision;
        durableTargetHash = durableResult.targetHash;
      }

      if (
        !durableSuggestionId ||
        durableRevision == null ||
        !durableTargetHash
      ) {
        throw new Error('Không thể tạo bản ghi đề xuất bền vững trên máy chủ.');
      }

      await session.authenticated((token) =>
        adminEnrichmentApi.apply(token, {
          entryId: entry.id,
          topicId: effectiveTopicId,
          senseId: selectedSenseId,
          candidateId: selectedCandidate.candidateId,
          provider: selectedCandidate.provenance.provider,
          suggestionId: durableSuggestionId,
          revision: durableRevision,
          targetHash: durableTargetHash,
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
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.status === 409) {
        setLifecycle('CONFLICT');
        setErrorMessage(
          'Xung đột phiên bản (Revision Conflict): Bản ghi đã được người khác chỉnh sửa trên máy chủ. Vui lòng tải lại dữ liệu.',
        );
      } else if (
        err instanceof ApiClientError &&
        (err.code === 'DRAFT_REQUIRED' || err.status === 422)
      ) {
        setLifecycle('ERROR');
        setErrorMessage(
          'Chủ đề hoặc từ vựng mục tiêu phải ở trạng thái DRAFT để có thể áp dụng dữ liệu.',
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
    if (!selectedCandidate || !isCandidateApproved || isPublished) return;

    // If no topic selected, prompt user to select a target topic to bind
    if (!selectedTopicId) {
      const firstDraft = topics.find((t) => t.status === 'DRAFT')?.id ?? '';
      setPromptTopicId(firstDraft);
      setTopicPromptOpen(true);
      return;
    }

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
        className={cn(
          'flex flex-col p-0 gap-0 overflow-hidden border border-border/80 bg-background shadow-2xl',
          isFullscreen
            ? '!fixed !inset-0 !top-0 !left-0 !translate-x-0 !translate-y-0 !w-screen !h-screen !max-w-none !max-h-none !rounded-none !border-0 z-50'
            : 'sm:max-w-5xl md:max-w-5xl lg:max-w-6xl w-full h-[90vh] max-h-[92dvh] rounded-3xl transition-all duration-150',
        )}
        style={
          isFullscreen
            ? {
                width: '100vw',
                height: '100vh',
                maxWidth: '100vw',
                maxHeight: '100vh',
                top: 0,
                left: 0,
                transform: 'none',
                borderRadius: 0,
              }
            : {
                maxWidth: 'min(95vw, 1180px)',
                height: 'min(90vh, 880px)',
                width: '100%',
              }
        }
      >
        {/* Fullscreen Toggle Button - positioned beside the close button */}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setIsFullscreen((prev) => !prev)}
          className="absolute top-2 right-10 z-20 text-text-muted hover:text-foreground cursor-pointer"
          title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          aria-label={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
        >
          {isFullscreen ? (
            <Minimize2 className="size-4" aria-hidden />
          ) : (
            <Maximize2 className="size-4" aria-hidden />
          )}
        </Button>

        {/* Header Section */}
        <div className="shrink-0 border-b border-border/60 bg-gradient-to-b from-surface via-surface/95 to-surface/90 p-4 sm:p-5 md:p-6 space-y-3 sm:space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-20 sm:pr-22">
            <div className="flex items-center gap-3">
              <span className="flex size-10 sm:size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-primary/5 text-primary border border-primary/20 shadow-xs shrink-0">
                <Sparkles className="size-5 sm:size-6" aria-hidden />
              </span>
              <div>
                <DialogTitle className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                  <span>Làm giàu từ điển & Đề xuất CEFR</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-text-muted mt-0.5 leading-relaxed">
                  Tra cứu candidate từ các nguồn từ điển thật & nội bộ, so sánh
                  từng nghĩa, kiểm soát bản quyền và cập nhật vào bản nháp.
                </DialogDescription>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2">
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

              {/* Provider Governance Toggle Button */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowProviderPanel((prev) => !prev)}
                className={`h-8 gap-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  showProviderPanel
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/80 hover:bg-muted text-text-muted hover:text-foreground'
                }`}
                title="Quản lý cấu hình & giấy phép nguồn từ điển"
              >
                <Server className="size-3.5" aria-hidden />
                <span>Nguồn từ điển</span>
                {capabilities && (
                  <span className="rounded-full bg-primary/20 text-primary text-[10px] px-1.5 py-0.2 font-mono font-bold">
                    {
                      capabilities.providers.filter((p) => p.lookupAllowed)
                        .length
                    }
                    /{capabilities.providers.length}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {/* Collapsible Provider Status Governance Panel */}
          {showProviderPanel && (
            <div className="pt-1">
              <ProviderStatusPanel
                capabilities={capabilities}
                isLoading={isCapabilitiesLoading}
                onRefresh={fetchCapabilities}
                onClose={() => setShowProviderPanel(false)}
              />
            </div>
          )}

          {/* Target Context Bar (Sense & Topic) */}
          <div className="flex flex-col gap-2 rounded-xl bg-muted/40 border border-border/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Sense Context */}
              <div className="flex items-center gap-2 text-xs">
                <span className="flex size-5 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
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

              {entry.senses && entry.senses.length > 1 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sense-switch-select"
                    className="text-[11px] text-text-muted font-medium shrink-0"
                  >
                    Đổi nghĩa đích:
                  </label>
                  <NativeSelect
                    id="sense-switch-select"
                    value={selectedSenseId ?? ''}
                    onChange={(e) => handleSenseChange(e.target.value)}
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

            {/* Topic Context Line */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 pt-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
                  <FolderTree className="size-3" aria-hidden />
                </span>
                <span className="font-bold uppercase tracking-wider text-text-muted text-[11px] shrink-0">
                  Chủ đề đối chiếu:
                </span>
                {selectedTopic ? (
                  <span className="font-semibold text-foreground">
                    {selectedTopic.title}{' '}
                    <span className="text-text-muted font-normal text-[11px]">
                      ({selectedTopic.slug})
                    </span>
                  </span>
                ) : (
                  <span className="text-text-muted font-normal text-[11px]">
                    {isTopicsLoading
                      ? 'Đang tải chủ đề…'
                      : 'Chưa chọn (Tra cứu độc lập)'}
                  </span>
                )}
                {selectedTopic?.cefrLevel && (
                  <span className="rounded-md bg-secondary/20 border border-secondary/30 px-2 py-0.5 font-mono text-[11px] font-bold text-secondary-foreground">
                    {selectedTopic.cefrLevel}
                  </span>
                )}
                {topicsError && (
                  <span className="text-destructive font-normal text-[11px] flex items-center gap-1">
                    <span className="truncate max-w-[180px]" title={topicsError}>
                      ({topicsError})
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadTopics()}
                      className="underline font-semibold hover:text-foreground cursor-pointer"
                    >
                      Thử lại
                    </button>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                <label
                  htmlFor="topic-switch-select"
                  className="text-[11px] text-text-muted font-medium shrink-0"
                >
                  Gắn vào chủ đề:
                </label>
                <input
                  id="topic-search-input"
                  type="search"
                  placeholder="Lọc / tìm chủ đề..."
                  value={topicSearchTerm}
                  onChange={(e) => setTopicSearchTerm(e.target.value)}
                  className="h-11 w-28 sm:w-32 text-xs rounded-lg border border-border/80 bg-surface/90 px-2 py-0 placeholder:text-text-muted/60 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                  aria-label="Lọc tìm chủ đề"
                />
                <NativeSelect
                  id="topic-switch-select"
                  value={selectedTopicId ?? ''}
                  onChange={(e) => handleTopicChange(e.target.value)}
                  className="h-7 text-xs font-medium rounded-lg border-border/80 bg-surface/90 py-0 pl-2 pr-6 shadow-2xs max-w-full sm:max-w-xs"
                >
                  <option value="">
                    {isTopicsLoading
                      ? 'Đang nạp danh sách chủ đề…'
                      : topicsError
                        ? '-- Lỗi tải chủ đề (Vẫn có thể tra cứu độc lập) --'
                        : '-- Tra cứu độc lập (Không chọn chủ đề) --'}
                  </option>
                  {selectedTopic &&
                    !filteredTopics.some((t) => t.id === selectedTopic.id) && (
                      <option key={selectedTopic.id} value={selectedTopic.id}>
                        [{selectedTopic.cefrLevel}] {selectedTopic.title} ({selectedTopic.slug})
                        {selectedTopic.status === 'PUBLISHED' ? ' [PUBLISHED]' : ''}
                      </option>
                    )}
                  {filteredTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.cefrLevel}] {t.title} ({t.slug}){t.status === 'PUBLISHED' ? ' [PUBLISHED]' : ''}
                    </option>
                  ))}
                </NativeSelect>
                {topicsError && (
                  <button
                    type="button"
                    onClick={() => void loadTopics()}
                    className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                    title={topicsError}
                  >
                    <span>Lỗi tải chủ đề</span>
                    <span className="font-semibold underline">(Thử lại)</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Publication Notice: Informative, compact 1-line strip */}
          {isPublished && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-300/40 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-800 dark:text-sky-300">
              <BookOpen className="size-3.5 shrink-0" aria-hidden />
              <p className="truncate">
                <strong>Chế độ tra cứu & đối chiếu (Nội dung PUBLISHED):</strong> Bạn có thể tự do tra cứu từ điển; thao tác lưu DB bị khóa cho đến khi về DRAFT.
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
            <div className="md:w-68 flex items-center gap-2 px-2 py-1 md:py-0">
              <BookOpen
                className="size-4 text-text-muted shrink-0"
                aria-hidden
              />
              <NativeSelect
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="h-9 border-0 bg-transparent text-xs font-medium shadow-none focus-visible:ring-0 w-full"
              >
                <option value="">Tất cả nguồn cho phép</option>
                {capabilities?.providers && capabilities.providers.length > 0 ? (
                  capabilities.providers.map((p) => {
                    let badge = '';
                    if (p.id === 'SYNTHETIC') {
                      badge = '[Mô phỏng - Lưu OK]';
                    } else if (p.lookupAllowed) {
                      badge = p.applyAllowed
                        ? '[Live - Lưu OK]'
                        : '[Live - Chặn lưu DB]';
                    } else {
                      badge = p.configured ? '[Live - Bị chặn]' : '[Cần API Key]';
                    }
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} {badge}
                      </option>
                    );
                  })
                ) : (
                  <option value="">(Chưa có nhà cung cấp nào khả dụng)</option>
                )}
            </NativeSelect>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={
                lifecycle === 'FETCHING' ||
                !selectedSenseId ||
                !query.trim() ||
                (selectedProviderCap
                  ? !selectedProviderCap.lookupAllowed
                  : false)
              }
              className="h-10 px-5 gap-2 rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm transition-all active:scale-[0.98] shrink-0 cursor-pointer disabled:opacity-50"
              title={
                selectedProviderCap && !selectedProviderCap.lookupAllowed
                  ? 'Nguồn này hiện chưa cho phép tra cứu trực tiếp'
                  : 'Bắt đầu tra cứu từ điển'
              }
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

          {/* Provider Specific Alert Notices */}
          {selectedProviderCap && !selectedProviderCap.lookupAllowed && (
            <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
              <div className="space-y-1">
                <p className="font-bold">
                  {selectedProviderCap.name}: Tra cứu trực tiếp đang bị vô hiệu
                  hóa ({selectedProviderCap.reasonCode})
                </p>
                <p className="leading-relaxed">
                  {selectedProviderCap.reasonText ||
                    'Nguồn từ điển này hiện chưa đủ điều kiện kỹ thuật hoặc pháp lý để gọi API trực tiếp.'}
                </p>
                {selectedProviderCap.requiredEnvVarNames &&
                  selectedProviderCap.requiredEnvVarNames.length > 0 && (
                    <p className="pt-1 text-[11px] text-text-muted flex items-center gap-1.5 flex-wrap">
                      <KeyRound className="size-3 shrink-0" aria-hidden />
                      <span>Cần cấu hình:</span>
                      {selectedProviderCap.requiredEnvVarNames.map((env) => (
                        <code
                          key={env}
                          className="font-mono text-foreground bg-muted px-1 py-0.2 rounded border border-border/60"
                        >
                          {env}
                        </code>
                      ))}
                    </p>
                  )}
              </div>
            </div>
          )}

          {selectedProviderCap &&
            selectedProviderCap.lookupAllowed &&
            !selectedProviderCap.applyAllowed &&
            !lookupResult && (
              <div className="flex items-center gap-2 rounded-lg border border-sky-300/40 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-800 dark:text-sky-300">
                <Globe2 className="size-3.5 shrink-0" aria-hidden />
                <p className="truncate">
                  <strong>Tra cứu trực tiếp:</strong> Dữ liệu từ {selectedProviderCap.name} chỉ phục vụ đối chiếu và tham khảo (chính sách bản quyền).
                </p>
              </div>
            )}
        </div>

        {/* Modal Body: Scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {lifecycle === 'IDLE' && (
            <div className="rounded-3xl border border-border/70 bg-gradient-to-b from-primary/5 via-surface/40 to-surface/90 p-5 sm:p-6 md:p-8 text-center space-y-4 sm:space-y-5">
              <div className="mx-auto flex size-12 sm:size-14 items-center justify-center rounded-2xl sm:rounded-3xl bg-primary/10 border border-primary/20 text-primary shadow-xs ring-4 sm:ring-8 ring-primary/5">
                <BookOpen className="size-6 sm:size-7" aria-hidden />
              </div>

              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                  Sẵn sàng tra cứu dữ liệu bổ sung cho &ldquo;
                  {query || entry.headword}&rdquo;
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Chọn nguồn từ điển phù hợp và nhấn &ldquo;Tra cứu bổ
                  sung&rdquo; để nhận đề xuất định nghĩa, phiên âm, từ loại và
                  gợi ý CEFR.
                </p>
              </div>

              {/* Core Feature Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 max-w-2xl mx-auto text-left">
                <div className="rounded-xl border border-border/50 bg-surface/80 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ShieldCheck className="size-3.5 text-emerald-600" />
                    <span>Bản quyền kiểm định</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    Tự động phân biệt quyền tra cứu live và quyền lưu dữ liệu
                    vào DB.
                  </p>
                </div>
                <div className="rounded-xl border border-border/50 bg-surface/80 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Target className="size-3.5 text-primary" />
                    <span>Chính xác theo sense</span>
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug">
                    Gán định nghĩa và cấp độ CEFR riêng biệt cho từng nghĩa
                    đích.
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
                {errorGuidance?.title ||
                  'Nguồn dữ liệu bị chặn do chính sách bản quyền / cấu hình'}
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage ??
                  'Theo tài liệu STAGE4_SOURCE_LICENSE_DECISIONS, nguồn này chưa có giấy phép hợp lệ để trích xuất và hiển thị dữ liệu.'}
              </p>
              {errorGuidance?.actionHint && (
                <p className="text-xs text-foreground font-medium max-w-md mx-auto bg-surface/70 p-2.5 rounded-lg border border-border/60">
                  {errorGuidance.actionHint}
                </p>
              )}
            </div>
          )}

          {lifecycle === 'RATE_LIMIT' && (
            <div className="rounded-2xl border border-amber-300 bg-amber-500/10 p-6 text-center space-y-3">
              <Clock
                className="size-10 text-amber-700 dark:text-amber-400 mx-auto"
                aria-hidden
              />
              <h4 className="text-base font-bold text-foreground">
                {errorGuidance?.title || 'Quá giới hạn tần suất yêu cầu (429)'}
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              {errorGuidance?.actionHint && (
                <p className="text-xs text-foreground font-medium max-w-md mx-auto bg-surface/70 p-2.5 rounded-lg border border-border/60">
                  {errorGuidance.actionHint}
                </p>
              )}
              <Button
                className={secondaryButton}
                onClick={() => void handleSearch()}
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
                {errorGuidance?.title || 'Hết thời gian chờ phản hồi'}
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              {errorGuidance?.actionHint && (
                <p className="text-xs text-foreground font-medium max-w-md mx-auto bg-surface/70 p-2.5 rounded-lg border border-border/60">
                  {errorGuidance.actionHint}
                </p>
              )}
              <Button
                className={secondaryButton}
                onClick={() => void handleSearch()}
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
                {errorGuidance?.title || 'Đã xảy ra lỗi tra cứu'}
              </h4>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                {errorMessage}
              </p>
              {errorGuidance?.actionHint && (
                <p className="text-xs text-foreground font-medium max-w-md mx-auto bg-surface/70 p-2.5 rounded-lg border border-border/60">
                  {errorGuidance.actionHint}
                </p>
              )}
              <Button
                className={secondaryButton}
                onClick={() => void handleSearch()}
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
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px] text-text-muted uppercase"
                    >
                      {lookupResult.isLive ? 'LIVE LOOKUP' : 'SYNTHETIC'}
                    </Badge>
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
        <DialogFooter className="shrink-0 m-0 border-t border-border/60 bg-surface/95 backdrop-blur-md px-4 py-3 sm:px-6 sm:py-3.5 flex flex-row flex-wrap items-center justify-between gap-3 rounded-b-3xl z-10">
          <div className="flex items-center gap-2 text-xs">
            {selectedCandidate && !isCandidateApproved && (
              <span className="text-destructive font-semibold flex items-center gap-1.5 rounded-lg bg-destructive/10 px-2.5 py-1 border border-destructive/20">
                <ShieldAlert className="size-4" aria-hidden />
                <span>
                  Giấy phép nguồn chưa được duyệt — Nút áp dụng bị khóa
                </span>
              </span>
            )}
            {selectedCandidate && isCandidateApproved && isPublished && (
              <span className="text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1 border border-amber-300/40">
                <AlertTriangle className="size-4" aria-hidden />
                <span>Nội dung PUBLISHED — Chỉ xem đối chiếu, không thể ghi</span>
              </span>
            )}
            {selectedCandidate &&
              isCandidateApproved &&
              !isPublished &&
              !selectedTopicId && (
                <span className="text-sky-800 dark:text-sky-300 font-semibold flex items-center gap-1.5 rounded-lg bg-sky-500/10 px-2.5 py-1 border border-sky-300/40">
                  <Target className="size-4" aria-hidden />
                  <span>Tra cứu độc lập — Sẽ chọn chủ đề khi bấm Áp dụng</span>
                </span>
              )}
            {selectedCandidate &&
              isCandidateApproved &&
              !isPublished &&
              selectedTopicId && (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 border border-emerald-500/20">
                  <ShieldCheck className="size-4" aria-hidden />
                  <span>Sẵn sàng áp dụng vào bản nháp</span>
                </span>
              )}
            {!selectedCandidate && selectedTopic && (
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <span className="flex size-5 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
                  <Target className="size-3" aria-hidden />
                </span>
                <span>
                  Chủ đề đối chiếu:{' '}
                  <strong className="text-foreground font-semibold">
                    {selectedTopic.title}
                  </strong>
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-muted border border-border/50">
                  {selectedTopic.cefrLevel}
                </span>
              </div>
            )}
            {!selectedCandidate && !selectedTopic && (
              <div className="flex items-center gap-1.5 text-xs text-text-muted">
                <BookOpen className="size-3.5 shrink-0 text-text-muted" aria-hidden />
                <span>Tra cứu từ điển độc lập (Không yêu cầu chọn chủ đề)</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {selectedCandidate && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleReject()}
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
                className="h-9 px-4 text-xs font-semibold gap-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
                title={
                  !isCandidateApproved
                    ? 'Nguồn này bị chặn lưu do giấy phép chưa được duyệt'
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

      {/* Target Topic Selection Prompt (when applying from topicless lookup) */}
      <Dialog open={topicPromptOpen} onOpenChange={setTopicPromptOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl border border-border bg-background p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
              <FolderTree className="size-5" aria-hidden />
            </span>
            <div>
              <DialogTitle className="text-base font-bold text-foreground">
                Chọn Chủ đề để lưu bản nháp
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted mt-0.5">
                Tra cứu từ điển được thực hiện độc lập. Để áp dụng dữ liệu và lưu
                vết kiểm duyệt, vui lòng chọn một Chủ đề mục tiêu (DRAFT) để liên
                kết.
              </DialogDescription>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label
              htmlFor="prompt-topic-select"
              className="text-xs font-semibold text-foreground"
            >
              Chủ đề mục tiêu:
            </label>
            <NativeSelect
              id="prompt-topic-select"
              value={promptTopicId}
              onChange={(e) => setPromptTopicId(e.target.value)}
              className="w-full text-xs font-medium rounded-xl border-border bg-surface p-2"
            >
              <option value="">-- Chọn một chủ đề DRAFT --</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.cefrLevel}] {t.title} ({t.slug}){' '}
                  {t.status === 'PUBLISHED'
                    ? '[PUBLISHED - Không thể ghi]'
                    : '[DRAFT]'}
                </option>
              ))}
            </NativeSelect>
          </div>

          <DialogFooter className="pt-3 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTopicPromptOpen(false)}
              className="h-8 px-3 text-xs rounded-xl"
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={!promptTopicId}
              onClick={() => {
                const chosenTopic = topics.find((t) => t.id === promptTopicId);
                if (chosenTopic?.status === 'PUBLISHED') {
                  setErrorMessage(
                    'Chủ đề đã chọn đang ở trạng thái PUBLISHED. Vui lòng chọn một chủ đề DRAFT.',
                  );
                  setTopicPromptOpen(false);
                  return;
                }
                setSelectedTopicId(promptTopicId);
                setTopicPromptOpen(false);
                void executeApply(promptTopicId);
              }}
              className="h-8 px-4 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Xác nhận & Áp dụng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

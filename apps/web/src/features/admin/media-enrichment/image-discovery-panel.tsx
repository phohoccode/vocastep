/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Check,
  Loader2,
  Info,
  Maximize2,
  RefreshCw,
  X,
  FileCheck,
  ImageIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton, inputClass } from '@/components/ui';
import { adminMediaEnrichmentApi } from '@/lib/admin-media-enrichment-api';
import type {
  ImageCandidate,
  ImageProviderId,
  ImageLicenseType,
} from '@/lib/admin-media-enrichment-contracts';
import type { AdminMedia } from '@/lib/admin-types';

export interface ImageDiscoveryPanelProps {
  headword?: string;
  meaningVi?: string;
  definitionEn?: string;
  senseId?: string;
  entryId?: string;
  onSelectMedia: (media: AdminMedia) => void | Promise<void>;
  onClose?: () => void;
}

export function ImageDiscoveryPanel({
  headword = '',
  meaningVi = '',
  definitionEn = '',
  senseId,
  entryId,
  onSelectMedia,
  onClose,
}: ImageDiscoveryPanelProps) {
  const { session } = useAuth();

  // Auto-suggest search query: prioritize English headword + context or headword alone
  const defaultQuery = headword.trim() || meaningVi.trim() || 'vocabulary';
  const [query, setQuery] = useState(defaultQuery);
  const [provider, setProvider] = useState<ImageProviderId | 'ALL'>('ALL');
  const [licenseFilter, setLicenseFilter] = useState<
    'ALL_APPROVED' | 'CC0_ONLY' | 'CC_BY_SA' | 'ALL'
  >('ALL_APPROVED');

  const [candidates, setCandidates] = useState<ImageCandidate[]>([]);
  const [loading, setLoading] = useState(Boolean(headword));
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [modalImageError, setModalImageError] = useState(false);

  // Detail Modal / Candidate Inspection
  const [inspectedCandidate, setInspectedCandidate] = useState<ImageCandidate | null>(null);
  const [confirmSenseMatch, setConfirmSenseMatch] = useState(false);
  const [confirmRights, setConfirmRights] = useState(false);
  const [confirmShareAlike, setConfirmShareAlike] = useState(false);
  const [customAltText, setCustomAltText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<AdminMedia | null>(null);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await session.authenticated((token) =>
        adminMediaEnrichmentApi.searchImages(token, {
          query: query.trim(),
          senseId,
          entryId,
          headword,
          meaningVi,
          provider: provider !== 'ALL' ? provider : undefined,
          licenseFilter,
        }),
      );
      setCandidates(result.candidates);
      setHasSearched(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải kết quả tìm kiếm ảnh. Vui lòng kiểm tra kết nối mạng hoặc thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }, [query, senseId, entryId, headword, meaningVi, provider, licenseFilter, session]);

  // Initial search on mount if we have a headword
  useEffect(() => {
    let active = true;
    if (!headword || hasSearched) return;

    void session
      .authenticated((token) =>
        adminMediaEnrichmentApi.searchImages(token, {
          query,
          senseId,
          entryId,
          headword,
          meaningVi,
          provider: provider !== 'ALL' ? provider : undefined,
          licenseFilter,
        }),
      )
      .then((result) => {
        if (!active) return;
        setCandidates(result.candidates);
        setHasSearched(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải kết quả tìm kiếm ảnh. Vui lòng kiểm tra kết nối mạng hoặc thử lại.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [headword, hasSearched, query, senseId, entryId, meaningVi, provider, licenseFilter, session]);

  const openInspection = (candidate: ImageCandidate) => {
    setInspectedCandidate(candidate);
    setModalImageError(false);
    setConfirmSenseMatch(false);
    setConfirmRights(false);
    setConfirmShareAlike(false);
    setCustomAltText(
      meaningVi
        ? `Minh họa cho nét nghĩa: ${meaningVi} (${headword})`
        : candidate.title || headword,
    );
    setImportSuccess(null);
  };

  const handleImport = async () => {
    if (!inspectedCandidate || !confirmSenseMatch || !confirmRights) return;
    const needsShareAlike =
      inspectedCandidate.restrictions?.includes('SHARE_ALIKE') ||
      inspectedCandidate.license === 'CC_BY_SA';
    if (needsShareAlike && !confirmShareAlike) return;

    setImporting(true);
    setError(null);
    try {
      const result = await session.authenticated((token) =>
        adminMediaEnrichmentApi.importImage(token, {
          candidateId: inspectedCandidate.id,
          provider: inspectedCandidate.provider,
          targetSenseId: senseId,
          targetEntryId: entryId,
          confirmRights: true,
          acceptShareAlike: needsShareAlike ? true : undefined,
          altText: customAltText.trim() || `Minh họa nét nghĩa ${meaningVi || headword}`,
        }),
      );
      setImportSuccess(result.asset);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Lỗi khi nhập hình ảnh vào hệ thống. Vui lòng thử lại.',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleAttachImported = async () => {
    if (!importSuccess) return;
    await onSelectMedia(importSuccess);
    setInspectedCandidate(null);
    if (onClose) onClose();
  };

  // Helper for license badge styling (clean pill badge)
  const renderLicenseBadge = (
    license: ImageLicenseType,
    status: string,
    licenseName?: string,
  ) => {
    if (status === 'BLOCKED') {
      return (
        <Badge
          variant="secondary"
          className="border-rose-300 bg-rose-500/15 text-rose-800 text-[10px] font-semibold"
        >
          Không đủ điều kiện (Blocked)
        </Badge>
      );
    }
    if (license === 'CC0' || license === 'PDM') {
      return (
        <Badge
          variant="secondary"
          className="border-emerald-300 bg-emerald-500/15 text-emerald-800 text-[10px] font-semibold"
        >
          CC0 / Public Domain
        </Badge>
      );
    }
    if (license === 'CC_BY') {
      return (
        <Badge
          variant="secondary"
          className="border-sky-300 bg-sky-500/15 text-sky-800 text-[10px] font-semibold"
        >
          {licenseName || 'CC-BY'} (Ghi công)
        </Badge>
      );
    }
    if (license === 'CC_BY_SA') {
      return (
        <Badge
          variant="secondary"
          className="border-indigo-300 bg-indigo-500/15 text-indigo-800 text-[10px] font-semibold"
        >
          {licenseName || 'CC-BY-SA'} (Chia sẻ tương tự)
        </Badge>
      );
    }
    return (
      <Badge
        variant="secondary"
        className="border-amber-300 bg-amber-500/15 text-amber-800 text-[10px] font-semibold"
      >
        Cần xác minh
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sense Context Bar */}
      <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2 text-xs">
            <span className="font-semibold text-foreground text-sm">
              Tìm ảnh minh họa cho nét nghĩa cụ thể
            </span>
            <span className="text-text-muted">· Từ khóa:</span>
            <span className="font-bold text-foreground text-sm">
              {headword || 'Chưa có từ'}
            </span>
            {meaningVi && (
              <>
                <span className="text-text-muted">· Nét nghĩa:</span>
                <span className="font-semibold text-primary">
                  &ldquo;{meaningVi}&rdquo;
                </span>
              </>
            )}
          </div>
        </div>

        {definitionEn && (
          <p className="text-[11px] text-text-muted italic leading-snug">
            Định nghĩa tiếng Anh: {definitionEn}
          </p>
        )}

        {/* Compact Disambiguation Hint */}
        <div className="flex items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/50 px-2.5 py-1.5 text-[11px] text-amber-900">
          <AlertTriangle className="size-3.5 text-amber-600 shrink-0" aria-hidden />
          <p className="leading-snug">
            <strong>Cảnh báo đa nghĩa:</strong> Chọn ảnh minh họa đúng nét nghĩa{' '}
            <em>&ldquo;{meaningVi || headword}&rdquo;</em> (ví dụ: từ <em>accommodation</em> có thể mang nghĩa nơi ở/chỗ trọ hoặc sự điều tiết của mắt). Tránh chọn ảnh mang nghĩa khác của từ; bạn có thể điều chỉnh từ khóa tìm kiếm nếu cần.
          </p>
        </div>
      </div>

      {/* Unified Search & Filter Toolbar */}
      <div className="rounded-xl border border-border/80 bg-surface p-3.5 shadow-xs space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          {/* Search Input */}
          <div className="sm:col-span-5 relative">
            <Search
              className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder="Nhập từ khóa tìm ảnh tiếng Anh..."
              className={`${inputClass} pl-8 pr-7 text-xs h-9 bg-surface`}
              aria-label="Từ khóa tìm kiếm ảnh"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-foreground p-0.5"
                aria-label="Xóa từ khóa"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Provider Select */}
          <div className="sm:col-span-3">
            <NativeSelect
              value={provider}
              onChange={(e) => setProvider(e.target.value as ImageProviderId | 'ALL')}
              className="w-full text-xs h-9 bg-surface"
              aria-label="Chọn kho ảnh"
            >
              <option value="ALL">Tất cả kho ảnh</option>
              <option value="OPENVERSE">Openverse (CC)</option>
              <option value="WIKIMEDIA">Wikimedia Commons</option>
              <option value="UNSPLASH">Unsplash Free</option>
            </NativeSelect>
          </div>

          {/* License Filter */}
          <div className="sm:col-span-4">
            <NativeSelect
              value={licenseFilter}
              onChange={(e) =>
                setLicenseFilter(
                  e.target.value as 'ALL_APPROVED' | 'CC0_ONLY' | 'CC_BY_SA' | 'ALL',
                )
              }
              className="w-full text-xs h-9 bg-surface"
              aria-label="Lọc theo loại giấy phép"
            >
              <option value="ALL_APPROVED">Giấy phép hợp lệ (CC0, CC-BY)</option>
              <option value="CC0_ONLY">Chỉ CC0 / Public Domain</option>
              <option value="CC_BY_SA">CC-BY & CC-BY-SA</option>
              <option value="ALL">Tất cả kết quả</option>
            </NativeSelect>
          </div>
        </div>

        {/* Toolbar Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
          <p className="text-[11px] text-text-muted">
            Ưu tiên hình ảnh có giấy phép <strong>CC0</strong> hoặc <strong>CC-BY</strong> cho phép
            sử dụng giáo dục.
          </p>

          <Button
            type="button"
            onClick={() => void handleSearch()}
            disabled={loading || !query.trim()}
            className={`${primaryButton} text-xs h-8 px-4 gap-1.5`}
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Search className="size-3.5" aria-hidden />
            )}
            <span>Tìm ảnh</span>
          </Button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />
          <div className="space-y-1 flex-1">
            <p className="font-semibold">{error}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleSearch()}
            className="h-7 text-xs text-destructive hover:bg-destructive/20 gap-1"
          >
            <RefreshCw className="size-3" />
            <span>Thử lại</span>
          </Button>
        </div>
      )}

      {/* Results Area */}
      {loading ? (
        <div className="space-y-3 py-6">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
            <span>Đang tìm kiếm hình ảnh minh họa từ kho tài nguyên cấp phép...</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-border/60 bg-surface overflow-hidden space-y-2.5 p-2 animate-pulse"
              >
                <div className="aspect-[4/3] w-full rounded-lg bg-muted/50" />
                <div className="h-4 bg-muted/60 rounded w-3/4 mx-1" />
                <div className="h-3 bg-muted/40 rounded w-1/2 mx-1" />
              </div>
            ))}
          </div>
        </div>
      ) : candidates.length === 0 ? (
        hasSearched && (
          <div className="rounded-xl border border-dashed border-border/80 bg-muted/10 p-8 text-center space-y-2">
            <Info className="size-6 text-text-muted mx-auto" aria-hidden />
            <h5 className="text-sm font-semibold text-foreground">
              Không tìm thấy hình ảnh phù hợp
            </h5>
            <p className="text-xs text-text-muted max-w-md mx-auto">
              Thử điều chỉnh từ khóa tìm kiếm tiếng Anh hoặc nới lỏng bộ lọc giấy phép để tìm thêm ứng
              viên.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>
              Tìm thấy <strong>{candidates.length}</strong> ứng viên cho từ khóa &ldquo;{query}
              &rdquo;
            </span>
            <span className="text-[11px]">Nhấn vào ảnh để xem chi tiết bản quyền</span>
          </div>

          {/* Modern Responsive Image Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {candidates.map((candidate) => {
              const isBlocked = candidate.rightsStatus === 'BLOCKED';
              return (
                <div
                  key={candidate.id}
                  data-testid={`image-candidate-${candidate.id}`}
                  className={`group flex flex-col justify-between overflow-hidden rounded-xl border bg-surface transition-all ${
                    isBlocked
                      ? 'border-border/50 opacity-60 bg-muted/20'
                      : 'border-border/80 hover:border-primary/50 hover:shadow-sm'
                  }`}
                >
                  {/* Fixed Aspect Thumbnail Container */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/30">
                    {candidate.url && !imageErrors[candidate.id] ? (
                      <img
                        src={candidate.url}
                        alt={candidate.title || 'Ảnh minh họa'}
                        className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImageErrors((prev) => ({ ...prev, [candidate.id]: true }))
                        }
                      />
                    ) : (
                      <div className="size-full flex flex-col items-center justify-center p-3 text-center bg-muted/20 text-text-muted select-none">
                        <ImageIcon className="size-8 text-text-muted/50 mb-1" aria-hidden />
                        <span className="text-[11px] font-medium leading-tight">
                          Chưa có ảnh xem trước
                        </span>
                        <span className="text-[10px] text-text-muted/70 mt-0.5">
                          {candidate.mime === 'image/svg+xml'
                            ? 'Tệp vector SVG'
                            : 'Có thể xem trên trang nguồn'}
                        </span>
                      </div>
                    )}

                    {/* Subtle Top-Left License Pill */}
                    <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1">
                      <span className="backdrop-blur-xs bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-md font-medium shadow-xs">
                        {candidate.license === 'CC0' || candidate.license === 'PDM'
                          ? 'CC0 / Public Domain'
                          : candidate.licenseName || candidate.license.replace('_', '-')}
                      </span>
                      {isBlocked && (
                        <span className="backdrop-blur-xs bg-rose-600/90 text-white text-[10px] px-1.5 py-0.5 rounded-md font-bold shadow-xs">
                          Bị chặn
                        </span>
                      )}
                    </div>

                    {/* Quick Preview Icon Button */}
                    <button
                      type="button"
                      onClick={() => openInspection(candidate)}
                      aria-label="Xem chi tiết và kiểm tra bản quyền"
                      className="absolute bottom-2 right-2 z-10 rounded-md backdrop-blur-xs bg-black/60 p-1.5 text-white hover:bg-black/80 transition-colors shadow-xs"
                    >
                      <Maximize2 className="size-3.5" />
                    </button>
                  </div>

                  {/* Candidate Info */}
                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <h5
                        className="text-xs font-semibold text-foreground line-clamp-1"
                        title={candidate.title}
                      >
                        {candidate.title || 'Ảnh không tên'}
                      </h5>
                      <p className="text-[11px] text-text-muted line-clamp-1">
                        Nguồn: {candidate.provider} ·{' '}
                        {candidate.creator?.trim()
                          ? candidate.creator
                          : 'Chưa có thông tin tác giả'}
                      </p>
                      {isBlocked && (
                        <p className="text-[10px] text-rose-700 font-medium line-clamp-1">
                          Không đủ điều kiện (Blocked)
                        </p>
                      )}
                    </div>

                    {/* Card Actions */}
                    <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openInspection(candidate)}
                        aria-label="Chi tiết bản quyền"
                        className="text-[11px] h-7 px-2 text-text-muted hover:text-foreground"
                      >
                        Chi tiết bản quyền
                      </Button>

                      <Button
                        type="button"
                        disabled={isBlocked}
                        onClick={() => openInspection(candidate)}
                        className={`${
                          isBlocked ? 'opacity-50 cursor-not-allowed' : primaryButton
                        } text-[11px] h-7 px-2.5 font-semibold gap-1`}
                      >
                        {isBlocked ? 'Bị chặn' : 'Chọn ảnh này'}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Candidate Rights Inspection & Import Dialog (MODAL C) */}
      {inspectedCandidate && (
        <Dialog
          open={!!inspectedCandidate}
          onOpenChange={(open) => {
            if (!open) {
              setInspectedCandidate(null);
              setImportSuccess(null);
            }
          }}
        >
          <DialogContent
            className="sm:max-w-3xl lg:max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0 rounded-2xl border-border/80 bg-surface shadow-card"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            {/* Header */}
            <DialogHeader className="px-6 py-4 border-b border-border/60 bg-surface shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="size-4.5" aria-hidden />
                </span>
                <div>
                  <DialogTitle className="text-base font-bold text-foreground">
                    Kiểm tra bản quyền & Nhập hình ảnh
                  </DialogTitle>
                  <DialogDescription className="text-xs text-text-muted mt-0.5">
                    Xác nhận tính phù hợp với nét nghĩa và giấy phép trước khi lưu vào R2 dưới dạng
                    bản nháp (DRAFT).
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {/* Body: Two-column layout on Desktop */}
            <div className="p-6 overflow-y-auto flex-1 min-h-0">
              {importSuccess ? (
                /* Import Success State */
                <div className="rounded-xl border border-emerald-300 bg-emerald-500/10 p-6 text-center space-y-3">
                  <div className="flex size-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-700 mx-auto">
                    <FileCheck className="size-6" aria-hidden />
                  </div>
                  <div className="space-y-1">
                    <h5 className="text-sm font-bold text-emerald-950">
                      Đã nhập hình ảnh thành công vào hệ thống!
                    </h5>
                    <p className="text-xs text-emerald-800">
                      Tệp đã được lưu vào R2 với trạng thái <strong>DRAFT / Chờ duyệt</strong>.
                    </p>
                    <p className="font-mono text-xs text-text-muted">ID: {importSuccess.id}</p>
                  </div>
                  <div className="pt-2 flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      onClick={() => void handleAttachImported()}
                      className={`${primaryButton} text-xs h-9 px-5 font-semibold gap-1.5`}
                    >
                      <Check className="size-3.5" />
                      <span>Gắn ảnh này vào nét nghĩa</span>
                    </Button>
                  </div>
                </div>
              ) : (
                /* Two Column Layout */
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Image Preview & Direct Links */}
                  <div className="md:col-span-5 space-y-3">
                    {/* Controlled Size Image Preview Container */}
                    <div className="w-full h-56 sm:h-64 md:h-72 rounded-xl border border-border/80 bg-neutral-900/5 dark:bg-neutral-950 flex items-center justify-center overflow-hidden p-2 relative">
                      {inspectedCandidate.url && !modalImageError ? (
                        <img
                          src={inspectedCandidate.url}
                          alt={inspectedCandidate.title || 'Ảnh xem trước'}
                          className="max-h-full max-w-full object-contain rounded-lg shadow-2xs"
                          referrerPolicy="no-referrer"
                          onError={() => setModalImageError(true)}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-center space-y-2 text-text-muted">
                          <ImageIcon className="size-12 text-text-muted/40" aria-hidden />
                          <p className="text-xs font-semibold text-foreground">
                            Chưa có ảnh xem trước raster
                          </p>
                          <p className="text-[11px] text-text-muted max-w-xs leading-relaxed">
                            {inspectedCandidate.mime === 'image/svg+xml'
                              ? 'Tệp này ở định dạng SVG. Để bảo đảm an toàn, hệ thống không nhúng mã vector trực tiếp.'
                              : 'Máy chủ chưa cung cấp ảnh xem trước khả dụng cho tệp này.'}
                          </p>
                          {inspectedCandidate.sourceUrl && (
                            <a
                              href={inspectedCandidate.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1 font-medium"
                            >
                              <span>Mở tệp trên Wikimedia Commons</span>
                              <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Source & License Tags */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        {renderLicenseBadge(
                          inspectedCandidate.license,
                          inspectedCandidate.rightsStatus,
                          inspectedCandidate.licenseName,
                        )}
                        <Badge variant="outline" className="text-[10px]">
                          {inspectedCandidate.provider}
                        </Badge>
                      </div>

                      {inspectedCandidate.sourceUrl && (
                        <a
                          href={inspectedCandidate.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1 text-[11px]"
                        >
                          <span>Xem trang nguồn Commons</span>
                          <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Metadata, Alt Text, and Verification */}
                  <div className="md:col-span-7 space-y-4">
                    {/* Metadata Description List */}
                    <div className="rounded-xl border border-border/70 bg-muted/15 p-3.5 space-y-2 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-text-muted font-medium">Tiêu đề:</span>
                        <span className="col-span-2 font-medium text-foreground line-clamp-2">
                          {inspectedCandidate.title || 'Không có tiêu đề'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-text-muted font-medium">Tác giả / Nguồn:</span>
                        <span className="col-span-2 text-foreground">
                          {inspectedCandidate.creator?.trim()
                            ? inspectedCandidate.creator
                            : 'Chưa có thông tin tác giả'}{' '}
                          ({inspectedCandidate.provider})
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-text-muted font-medium">Giấy phép:</span>
                        <span className="col-span-2 flex items-center gap-2">
                          <span className="font-semibold text-primary">
                            {inspectedCandidate.license === 'CC0' || inspectedCandidate.license === 'PDM'
                              ? 'Creative Commons Zero (CC0 / Public Domain)'
                              : inspectedCandidate.licenseName}
                          </span>
                          {inspectedCandidate.licenseUrl && (
                            <a
                              href={inspectedCandidate.licenseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-0.5 text-[11px]"
                            >
                              <span>Điều khoản</span>
                              <ExternalLink className="size-2.5" />
                            </a>
                          )}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-text-muted font-medium">Ghi công chuẩn:</span>
                        <span className="col-span-2 text-[10px] font-mono text-text-muted break-all bg-surface p-1.5 rounded border border-border/50 select-all">
                          {inspectedCandidate.attribution}
                        </span>
                      </div>
                    </div>

                    {/* Blocked Warning */}
                    {inspectedCandidate.rightsStatus === 'BLOCKED' && (
                      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive space-y-2">
                        <div className="flex items-center gap-1.5 font-bold text-sm">
                          <AlertTriangle className="size-4 shrink-0" />
                          <span>Không được phép nhập hình ảnh này</span>
                        </div>
                        <p className="leading-relaxed font-medium">
                          {inspectedCandidate.restrictionReason ||
                            'Tệp không đáp ứng điều kiện bản quyền hoặc định dạng lưu trữ.'}
                        </p>
                        {inspectedCandidate.restrictions &&
                          inspectedCandidate.restrictions.length > 0 && (
                            <div className="pt-1.5 border-t border-destructive/20 space-y-1">
                              <span className="text-[11px] font-semibold text-destructive/90">
                                Mã ràng buộc từ máy chủ:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {inspectedCandidate.restrictions.map((r) => (
                                  <span
                                    key={r}
                                    className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-destructive/15 text-destructive border border-destructive/30"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                      </div>
                    )}

                    {/* Share-Alike Notice if applicable */}
                    {inspectedCandidate.rightsStatus !== 'BLOCKED' &&
                      (inspectedCandidate.restrictions?.includes('SHARE_ALIKE') ||
                        inspectedCandidate.license === 'CC_BY_SA') && (
                        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 text-xs text-sky-950">
                          <Info className="size-4 text-sky-600 shrink-0 mt-0.5" />
                          <div className="leading-snug">
                            <strong>Yêu cầu Share-Alike (CC BY-SA):</strong> Khi sử dụng hình ảnh này,
                            sản phẩm phái sinh phải được phát hành dưới cùng giấy phép tương thích.
                          </div>
                        </div>
                      )}

                    {/* Alt Text Input */}
                    {inspectedCandidate.rightsStatus !== 'BLOCKED' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label
                            htmlFor="candidate-alt-text"
                            className="font-semibold text-foreground"
                          >
                            Mô tả ảnh (Alt Text) hỗ trợ tiếp cận:
                          </label>
                          <span className="text-[11px] text-text-muted">
                            {customAltText.length}/255
                          </span>
                        </div>
                        <Input
                          id="candidate-alt-text"
                          value={customAltText}
                          onChange={(e) => setCustomAltText(e.target.value)}
                          className={`${inputClass} text-xs h-9 bg-surface`}
                          placeholder="Mô tả ngắn gọn nội dung ảnh minh họa nét nghĩa..."
                          maxLength={255}
                        />
                      </div>
                    )}

                    {/* Editorial Verification Checklist */}
                    {inspectedCandidate.rightsStatus !== 'BLOCKED' && (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-2.5 text-xs">
                        <h6 className="font-bold text-foreground flex items-center gap-1.5">
                          <ShieldCheck className="size-3.5 text-primary" />
                          <span>Cam kết thẩm định quản trị viên (Editorial Verification):</span>
                        </h6>

                        {/* Checkbox 1: Sense Match */}
                        <label className="flex items-start gap-2.5 p-2 rounded-lg border border-border/50 bg-surface/70 hover:bg-surface cursor-pointer transition-colors">
                          <input
                            type="checkbox"
                            checked={confirmSenseMatch}
                            onChange={(e) => setConfirmSenseMatch(e.target.checked)}
                            className="mt-0.5 rounded border-border text-primary focus:ring-primary size-4 shrink-0"
                          />
                          <span className="text-foreground leading-snug">
                            Tôi xác nhận hình ảnh này minh họa{' '}
                            <strong>chính xác nét nghĩa</strong>{' '}
                            <em>&ldquo;{meaningVi || headword}&rdquo;</em>, không gây hiểu nhầm sang
                            nét nghĩa khác của từ.
                          </span>
                        </label>

                        {/* Checkbox 2: Rights & DRAFT */}
                        <label className="flex items-start gap-2.5 p-2 rounded-lg border border-border/50 bg-surface/70 hover:bg-surface cursor-pointer transition-colors">
                          <input
                            type="checkbox"
                            checked={confirmRights}
                            onChange={(e) => setConfirmRights(e.target.checked)}
                            className="mt-0.5 rounded border-border text-primary focus:ring-primary size-4 shrink-0"
                          />
                          <span className="text-foreground leading-snug">
                            Tôi đã kiểm tra giấy phép (<em>{inspectedCandidate.licenseName}</em>) và
                            đồng ý nhập tệp vào R2 dưới trạng thái{' '}
                            <strong>Bản nháp (DRAFT)</strong> chờ kiểm duyệt.
                          </span>
                        </label>

                        {/* Checkbox 3: Share-Alike Acceptance */}
                        {(inspectedCandidate.restrictions?.includes('SHARE_ALIKE') ||
                          inspectedCandidate.license === 'CC_BY_SA') && (
                          <label className="flex items-start gap-2.5 p-2 rounded-lg border border-sky-300/60 bg-sky-50/50 hover:bg-sky-50 cursor-pointer transition-colors">
                            <input
                              type="checkbox"
                              checked={confirmShareAlike}
                              onChange={(e) => setConfirmShareAlike(e.target.checked)}
                              className="mt-0.5 rounded border-border text-primary focus:ring-primary size-4 shrink-0"
                            />
                            <span className="text-sky-950 leading-snug">
                              Tôi đồng ý tuân thủ nghĩa vụ <strong>Chia sẻ tương tự (Share-Alike)</strong> theo điều khoản giấy phép.
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            {!importSuccess && (
              <div className="px-6 py-3.5 border-t border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] text-text-muted">
                  Tệp sẽ được lưu trữ an toàn trên Cloudflare R2 ở trạng thái DRAFT.
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setInspectedCandidate(null)}
                    className={`${secondaryButton} text-xs h-8 px-3.5`}
                    disabled={importing}
                  >
                    Đóng
                  </Button>

                  {inspectedCandidate.rightsStatus !== 'BLOCKED' ? (
                    <Button
                      type="button"
                      disabled={
                        !confirmSenseMatch ||
                        !confirmRights ||
                        ((inspectedCandidate.restrictions?.includes('SHARE_ALIKE') ||
                          inspectedCandidate.license === 'CC_BY_SA') &&
                          !confirmShareAlike) ||
                        importing ||
                        !customAltText.trim()
                      }
                      onClick={() => void handleImport()}
                      className={`${primaryButton} text-xs h-8 px-4 font-semibold gap-1.5`}
                    >
                      {importing ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" aria-hidden />
                          <span>Đang lưu vào R2...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="size-3.5" aria-hidden />
                          <span>Xác nhận & Nhập bản nháp (DRAFT)</span>
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      disabled
                      className="opacity-50 text-xs h-8 px-4 font-semibold gap-1.5 bg-muted text-text-muted cursor-not-allowed"
                    >
                      <AlertTriangle className="size-3.5" />
                      <span>Bị chặn (Không thể nhập)</span>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

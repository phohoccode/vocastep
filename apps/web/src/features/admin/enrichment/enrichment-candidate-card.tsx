'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Globe2,
} from 'lucide-react';
import {
  sanitizeHtmlToPlainText,
  type EnrichmentCandidate,
} from '@/lib/admin-enrichment-contracts';

interface EnrichmentCandidateCardProps {
  candidate: EnrichmentCandidate;
  isSelected: boolean;
  onSelect: (candidate: EnrichmentCandidate) => void;
}

export function EnrichmentCandidateCard({
  candidate,
  isSelected,
  onSelect,
}: EnrichmentCandidateCardProps) {
  const { cefrSuggestion, provenance } = candidate;

  const isApproved =
    provenance.licenseStatus === 'APPROVED' ||
    provenance.licenseStatus === 'APPROVED_TEST_ONLY';

  const isHeuristic = cefrSuggestion.evidenceType === 'HEURISTIC_UNVERIFIED';
  const isUnknownCefr =
    !cefrSuggestion.level || cefrSuggestion.level === 'UNKNOWN';

  // Sanitize upstream texts against XSS
  const cleanDefinition = sanitizeHtmlToPlainText(candidate.definitionEn);
  const cleanExample = sanitizeHtmlToPlainText(candidate.exampleSentence);

  return (
    <Card
      role="radio"
      aria-checked={isSelected}
      tabIndex={0}
      onClick={() => onSelect(candidate)}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onSelect(candidate);
        }
      }}
      className={`relative cursor-pointer transition-all p-4 rounded-xl border text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary ${
        isSelected
          ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary'
          : 'border-border/70 bg-surface hover:border-primary/40 hover:bg-muted/10'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          {/* Provider Live / Synthetic badge */}
          <Badge
            variant="outline"
            className={`font-mono text-[10px] px-1.5 py-0 font-bold uppercase tracking-wider ${
              candidate.isLive
                ? 'border-sky-400 text-sky-700 bg-sky-50 dark:bg-sky-950/30 dark:text-sky-300'
                : 'border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300'
            }`}
          >
            {candidate.isLive ? (
              <span className="inline-flex items-center gap-1">
                <Globe2 className="size-2.5" aria-hidden />
                LIVE
              </span>
            ) : (
              'MÔ PHỎNG'
            )}
          </Badge>

          {candidate.partOfSpeech && (
            <Badge
              variant="outline"
              className="font-mono text-xs uppercase bg-muted/60 text-foreground border-border font-semibold"
            >
              {candidate.partOfSpeech}
            </Badge>
          )}

          {candidate.ipa && (
            <span className="font-mono text-xs text-text-muted" lang="en">
              {candidate.ipa}
            </span>
          )}
        </div>

        {/* CEFR Level Pill */}
        <div className="flex items-center gap-1.5">
          <Badge
            variant={isUnknownCefr || isHeuristic ? 'outline' : 'default'}
            className={`font-mono text-xs font-bold ${
              isUnknownCefr
                ? 'border-border text-text-muted bg-muted/40'
                : isHeuristic
                  ? 'border-amber-400 text-amber-800 bg-amber-50/60 dark:bg-amber-950/20 dark:text-amber-300'
                  : 'bg-primary text-primary-foreground'
            }`}
          >
            {isUnknownCefr ? 'CEFR: Chưa có' : `CEFR: ${cefrSuggestion.level}`}
          </Badge>
          {isHeuristic && !isUnknownCefr && (
            <span
              title="Gợi ý Heuristic — Chưa qua kiểm định khảo thí CEFR"
              className="text-amber-700 inline-flex items-center"
            >
              <AlertTriangle className="size-3.5" aria-hidden />
            </span>
          )}
        </div>
      </div>

      {/* English Definition */}
      <p
        className="text-xs leading-relaxed text-foreground font-medium mb-2.5 line-clamp-3"
        lang="en"
      >
        {cleanDefinition || '(Không có định nghĩa tiếng Anh)'}
      </p>

      {/* Example Sentence */}
      {cleanExample && (
        <p
          className="text-[11px] italic text-text-muted mb-2.5 border-l-2 border-border/80 pl-2 line-clamp-2"
          lang="en"
        >
          &ldquo;{cleanExample}&rdquo;
        </p>
      )}

      {/* Vietnamese meaning indicator */}
      <div className="text-[11px] text-text-muted mb-3 flex items-center gap-1">
        <span className="font-semibold">Nghĩa Việt:</span>
        {candidate.meaningVi ? (
          <span className="text-foreground font-medium">
            {candidate.meaningVi}
          </span>
        ) : (
          <span className="italic text-text-muted/80">
            Chưa có từ nguồn upstream
          </span>
        )}
      </div>

      {/* Provenance & License Banner */}
      <div className="pt-2 border-t border-border/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span
          className="font-semibold text-text-muted truncate max-w-[180px]"
          title={provenance.providerName}
        >
          {provenance.providerName}
        </span>

        {isApproved ? (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="size-3.5" aria-hidden />
            <span>Giấy phép hợp lệ</span>
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1 font-semibold text-destructive"
            title={provenance.licenseNotice ?? 'Chưa được phê duyệt'}
          >
            <ShieldAlert className="size-3.5" aria-hidden />
            <span>Chặn bản quyền</span>
          </span>
        )}
      </div>

      {isSelected && (
        <div className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
          <CheckCircle2 className="size-3.5" aria-hidden />
        </div>
      )}
    </Card>
  );
}

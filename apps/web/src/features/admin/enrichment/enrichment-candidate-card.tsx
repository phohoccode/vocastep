'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { EnrichmentCandidate } from '@/lib/admin-enrichment-contracts';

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
            variant={isHeuristic ? 'outline' : 'default'}
            className={`font-mono text-xs font-bold ${
              isHeuristic
                ? 'border-amber-400 text-amber-800 bg-amber-50/60 dark:bg-amber-950/20'
                : 'bg-primary text-primary-foreground'
            }`}
          >
            CEFR: {cefrSuggestion.level}
          </Badge>
          {isHeuristic && (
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
        className="text-xs leading-relaxed text-foreground font-medium mb-3 line-clamp-3"
        lang="en"
      >
        {candidate.definitionEn ?? '(Không có định nghĩa tiếng Anh)'}
      </p>

      {/* Example Sentence */}
      {candidate.exampleSentence && (
        <p
          className="text-[11px] italic text-text-muted mb-3 border-l-2 border-border/80 pl-2 line-clamp-2"
          lang="en"
        >
          &ldquo;{candidate.exampleSentence}&rdquo;
        </p>
      )}

      {/* Provenance & License Banner */}
      <div className="pt-2 border-t border-border/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span
          className="font-semibold text-text-muted truncate max-w-[200px]"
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
        <div className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <CheckCircle2 className="size-3.5" aria-hidden />
        </div>
      )}
    </Card>
  );
}

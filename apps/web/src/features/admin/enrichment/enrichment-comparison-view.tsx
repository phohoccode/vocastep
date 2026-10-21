'use client';

import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { AlertTriangle, Info, Globe2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AdminEntry, AdminSense } from '@/lib/admin-types';
import {
  sanitizeHtmlToPlainText,
  type EnrichmentCandidate,
  type EnrichmentFieldSelection,
  type EnrichmentFieldValues,
} from '@/lib/admin-enrichment-contracts';
import { CEFR_CODES } from '@/lib/types';
import { inputClass } from '@/components/ui';

interface EnrichmentComparisonViewProps {
  entry: AdminEntry;
  sense?: AdminSense;
  candidate: EnrichmentCandidate;
  selectedFields: EnrichmentFieldSelection;
  onToggleField: (field: keyof EnrichmentFieldSelection) => void;
  editedValues: EnrichmentFieldValues;
  onChangeValue: (
    field: keyof EnrichmentFieldValues,
    value: string | null,
  ) => void;
}

export function EnrichmentComparisonView({
  entry,
  sense,
  candidate,
  selectedFields,
  onToggleField,
  editedValues,
  onChangeValue,
}: EnrichmentComparisonViewProps) {
  const { provenance, cefrSuggestion } = candidate;
  const isApproved =
    provenance.licenseStatus === 'APPROVED' ||
    provenance.licenseStatus === 'APPROVED_TEST_ONLY';

  // Helper to determine if an existing field will be overwritten
  const checkOverwrite = (
    currentVal: string | null | undefined,
    newVal: string | null | undefined,
  ) => {
    return Boolean(
      currentVal &&
      currentVal.trim() &&
      newVal &&
      currentVal.trim() !== newVal.trim(),
    );
  };

  return (
    <div className="space-y-6">
      {/* Provenance and License summary header */}
      <Card className="rounded-xl border border-border/80 bg-surface/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Nguồn đề xuất:
            </span>
            <span className="text-xs font-semibold text-foreground">
              {provenance.providerName}
            </span>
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
                  LIVE HTTP
                </span>
              ) : (
                'MÔ PHỎNG NỘI BỘ'
              )}
            </Badge>
            {provenance.datasetVersion && (
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                {provenance.datasetVersion}
              </span>
            )}
          </div>

          <Badge
            variant={isApproved ? 'default' : 'destructive'}
            className={
              isApproved
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-300 font-semibold text-xs inline-flex items-center gap-1'
                : 'font-semibold text-xs inline-flex items-center gap-1'
            }
          >
            {isApproved ? (
              <>
                <ShieldCheck className="size-3.5" aria-hidden />
                <span>Giấy phép hợp lệ (Cho phép áp dụng)</span>
              </>
            ) : (
              <>
                <ShieldAlert className="size-3.5" aria-hidden />
                <span>Chặn áp dụng do bản quyền (Chỉ tham khảo)</span>
              </>
            )}
          </Badge>
        </div>

        <div className="grid gap-1.5 text-xs text-text-muted sm:grid-cols-2">
          <p>
            <strong className="text-foreground">Ghi công (Attribution):</strong>{' '}
            {provenance.attribution}
          </p>
          <p>
            <strong className="text-foreground">Thời gian thu thập:</strong>{' '}
            {new Date(provenance.retrievedAt).toLocaleString('vi-VN')}
          </p>
        </div>

        {provenance.licenseNotice && (
          <p
            className={`text-xs p-2.5 rounded-lg border leading-relaxed ${
              isApproved
                ? 'bg-emerald-50/50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300'
                : 'bg-destructive/10 border-destructive/30 text-destructive font-medium'
            }`}
          >
            {provenance.licenseNotice}
          </p>
        )}

        {!isApproved && (
          <div className="rounded-lg border border-amber-300 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed space-y-1">
            <p className="font-semibold flex items-center gap-1">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              <span>Chính sách kiểm soát nguồn dữ liệu chưa cấp phép:</span>
            </p>
            <p>
              Văn bản gốc từ nhà cung cấp này không được lưu vào cơ sở dữ liệu VocaStep.
              Admin có thể dùng nội dung này làm tài liệu tham khảo và tự biên soạn độc lập.
              Nội dung do Admin tự soạn sẽ có xuất xứ được ghi nhận là{' '}
              <code className="font-mono font-bold bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded text-[11px]">
                admin_authored
              </code>.
            </p>
          </div>
        )}
      </Card>

      {/* Field-by-Field Comparison Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
            So sánh dữ liệu & Chọn trường áp dụng
          </h3>
          <span className="text-xs text-text-muted">
            Tick chọn các trường bạn muốn ghi đè vào bản nháp
          </span>
        </div>

        {/* 1. Headword */}
        <ComparisonFieldRow
          label="Từ vựng (Headword)"
          field="headword"
          isSelected={Boolean(selectedFields.headword)}
          onToggle={() => onToggleField('headword')}
          currentValue={entry.headword}
          proposedValue={candidate.headword}
          isOverwriting={checkOverwrite(entry.headword, editedValues.headword)}
        >
          <Input
            value={editedValues.headword ?? ''}
            onChange={(e) => onChangeValue('headword', e.target.value)}
            className={inputClass}
            placeholder="Nhập từ vựng..."
            maxLength={255}
          />
        </ComparisonFieldRow>

        {/* 2. IPA */}
        <ComparisonFieldRow
          label="Phiên âm (IPA)"
          field="ipa"
          isSelected={Boolean(selectedFields.ipa)}
          onToggle={() => onToggleField('ipa')}
          currentValue={entry.ipa}
          proposedValue={candidate.ipa}
          isOverwriting={checkOverwrite(entry.ipa, editedValues.ipa)}
          missingNotice={
            !candidate.ipa
              ? 'Nguồn từ điển không cung cấp phiên âm IPA cho mục từ này.'
              : undefined
          }
        >
          <Input
            value={editedValues.ipa ?? ''}
            onChange={(e) => onChangeValue('ipa', e.target.value)}
            className={inputClass}
            placeholder="VD: /bæŋk/"
            maxLength={120}
          />
        </ComparisonFieldRow>

        {/* 3. Part of Speech */}
        <ComparisonFieldRow
          label="Từ loại (Part of Speech)"
          field="partOfSpeech"
          isSelected={Boolean(selectedFields.partOfSpeech)}
          onToggle={() => onToggleField('partOfSpeech')}
          currentValue={sense?.partOfSpeech}
          proposedValue={candidate.partOfSpeech}
          isOverwriting={checkOverwrite(
            sense?.partOfSpeech,
            editedValues.partOfSpeech,
          )}
        >
          <Input
            value={editedValues.partOfSpeech ?? ''}
            onChange={(e) => onChangeValue('partOfSpeech', e.target.value)}
            className={inputClass}
            placeholder="noun, verb, adjective..."
            maxLength={60}
          />
        </ComparisonFieldRow>

        {/* 4. Definition EN */}
        <ComparisonFieldRow
          label="Định nghĩa tiếng Anh (Definition EN)"
          field="definitionEn"
          isSelected={Boolean(selectedFields.definitionEn)}
          onToggle={() => onToggleField('definitionEn')}
          currentValue={sense?.definitionEn}
          proposedValue={sanitizeHtmlToPlainText(candidate.definitionEn)}
          isOverwriting={checkOverwrite(
            sense?.definitionEn,
            editedValues.definitionEn,
          )}
        >
          <Textarea
            value={editedValues.definitionEn ?? ''}
            onChange={(e) => onChangeValue('definitionEn', e.target.value)}
            className={inputClass}
            rows={3}
            placeholder="Định nghĩa bằng tiếng Anh..."
            maxLength={500}
          />
        </ComparisonFieldRow>

        {/* 5. Meaning VI */}
        <ComparisonFieldRow
          label="Nghĩa tiếng Việt (Meaning VI)"
          field="meaningVi"
          isSelected={Boolean(selectedFields.meaningVi)}
          onToggle={() => onToggleField('meaningVi')}
          currentValue={sense?.meaningVi}
          proposedValue={candidate.meaningVi}
          isOverwriting={checkOverwrite(
            sense?.meaningVi,
            editedValues.meaningVi,
          )}
          missingNotice={
            !candidate.meaningVi
              ? 'Nguồn upstream không cung cấp bản dịch tiếng Việt. Admin có thể tự soạn hoặc bỏ chọn để giữ nguyên nghĩa hiện tại.'
              : undefined
          }
        >
          <Input
            value={editedValues.meaningVi ?? ''}
            onChange={(e) => onChangeValue('meaningVi', e.target.value)}
            className={inputClass}
            placeholder="Giải nghĩa tiếng Việt (Admin authored)..."
            maxLength={255}
          />
        </ComparisonFieldRow>

        {/* 6. Example Sentence EN */}
        <ComparisonFieldRow
          label="Ví dụ tiếng Anh (Example EN)"
          field="exampleSentence"
          isSelected={Boolean(selectedFields.exampleSentence)}
          onToggle={() => onToggleField('exampleSentence')}
          currentValue={sense?.exampleSentence}
          proposedValue={sanitizeHtmlToPlainText(candidate.exampleSentence)}
          isOverwriting={checkOverwrite(
            sense?.exampleSentence,
            editedValues.exampleSentence,
          )}
        >
          <Textarea
            value={editedValues.exampleSentence ?? ''}
            onChange={(e) => onChangeValue('exampleSentence', e.target.value)}
            className={inputClass}
            rows={2}
            placeholder="Câu ví dụ tiếng Anh..."
            maxLength={500}
          />
        </ComparisonFieldRow>

        {/* 7. Example Translation VI */}
        <ComparisonFieldRow
          label="Dịch ví dụ tiếng Việt (Example VI)"
          field="exampleTranslationVi"
          isSelected={Boolean(selectedFields.exampleTranslationVi)}
          onToggle={() => onToggleField('exampleTranslationVi')}
          currentValue={sense?.exampleTranslationVi}
          proposedValue={candidate.exampleTranslationVi}
          isOverwriting={checkOverwrite(
            sense?.exampleTranslationVi,
            editedValues.exampleTranslationVi,
          )}
          missingNotice={
            !candidate.exampleTranslationVi
              ? 'Nguồn từ điển không có bản dịch ví dụ tiếng Việt.'
              : undefined
          }
        >
          <Textarea
            value={editedValues.exampleTranslationVi ?? ''}
            onChange={(e) =>
              onChangeValue('exampleTranslationVi', e.target.value)
            }
            className={inputClass}
            rows={2}
            placeholder="Bản dịch tiếng Việt của câu ví dụ (Admin authored)..."
            maxLength={500}
          />
        </ComparisonFieldRow>

        {/* 8. CEFR Level */}
        <ComparisonFieldRow
          label="Cấp độ CEFR"
          field="cefrLevel"
          isSelected={Boolean(selectedFields.cefrLevel)}
          onToggle={() => onToggleField('cefrLevel')}
          currentValue={sense?.cefrLevel}
          proposedValue={
            cefrSuggestion.level !== 'UNKNOWN'
              ? cefrSuggestion.level
              : 'Chưa có từ nguồn upstream'
          }
          isOverwriting={checkOverwrite(
            sense?.cefrLevel,
            editedValues.cefrLevel,
          )}
          heuristicNotice={
            cefrSuggestion.evidenceType === 'HEURISTIC_UNVERIFIED'
              ? 'Gợi ý CEFR này dựa trên heuristic unverified, không phải dữ liệu khảo thí chuẩn. Hãy cân nhắc kỹ trước khi áp dụng.'
              : undefined
          }
          missingNotice={
            cefrSuggestion.level === 'UNKNOWN'
              ? 'Nguồn upstream không cung cấp cấp độ CEFR. Bạn có thể tự đánh giá và chọn cấp độ phù hợp.'
              : undefined
          }
        >
          <div className="space-y-2">
            <NativeSelect
              value={editedValues.cefrLevel ?? ''}
              onChange={(e) =>
                onChangeValue('cefrLevel', e.target.value || null)
              }
              className={inputClass}
            >
              <option value="">(Chưa xác định)</option>
              {CEFR_CODES.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </NativeSelect>

            <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
              <span>Bằng chứng:</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {cefrSuggestion.evidenceType}
              </Badge>
              <span className="italic">{cefrSuggestion.note}</span>
            </div>
          </div>
        </ComparisonFieldRow>
      </div>
    </div>
  );
}

interface ComparisonFieldRowProps {
  label: string;
  field?: string;
  isSelected: boolean;
  onToggle: () => void;
  currentValue?: string | null;
  proposedValue?: string | null;
  isOverwriting: boolean;
  missingNotice?: string;
  heuristicNotice?: string;
  children: React.ReactNode;
}

function ComparisonFieldRow({
  label,
  isSelected,
  onToggle,
  currentValue,
  isOverwriting,
  missingNotice,
  heuristicNotice,
  children,
}: ComparisonFieldRowProps) {
  return (
    <Card className="rounded-xl border border-border/70 bg-surface p-3.5 transition-all focus-within:border-primary/40 focus-within:ring-1 focus-within:ring-primary/20">
      <div className="space-y-3">
        {/* Row Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
          <label className="flex items-center gap-2.5 text-xs font-bold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={onToggle}
              className="size-4 rounded border-border text-primary focus:ring-primary focus:ring-offset-0 cursor-pointer"
            />
            <span>{label}</span>
          </label>

          <div className="flex items-center gap-2">
            {isOverwriting && (
              <Badge
                variant="outline"
                className="bg-amber-500/10 text-amber-800 border-amber-300 dark:bg-amber-950/20 dark:text-amber-300 text-[11px] font-semibold"
              >
                <AlertTriangle className="size-3 mr-1" aria-hidden />
                Ghi đè giá trị hiện tại
              </Badge>
            )}
            {isSelected ? (
              <span className="text-xs font-semibold text-primary">
                Sẽ áp dụng
              </span>
            ) : (
              <span className="text-xs text-text-muted">Bỏ qua</span>
            )}
          </div>
        </div>

        {/* Side-by-side or stacked grid: Current vs Proposed */}
        <div className="grid gap-3 sm:grid-cols-2">
          {/* Current Value */}
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Hiện tại trong DB:
            </span>
            <div className="rounded-lg border border-border/60 bg-muted/40 p-2.5 text-xs text-foreground min-h-[38px] break-words">
              {currentValue ? (
                <span>{currentValue}</span>
              ) : (
                <span className="italic text-text-muted">
                  (Chưa có dữ liệu)
                </span>
              )}
            </div>
          </div>

          {/* Proposed / Editable Value */}
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Giá trị đề xuất (Có thể chỉnh sửa):
            </span>
            {children}
          </div>
        </div>

        {/* Notices */}
        {missingNotice && (
          <p className="text-[11px] text-amber-800 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20 p-2 rounded-md border border-amber-200/60 leading-relaxed">
            <Info className="size-3.5 inline mr-1 -mt-0.5" aria-hidden />
            {missingNotice}
          </p>
        )}

        {heuristicNotice && (
          <p className="text-[11px] text-amber-800 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20 p-2 rounded-md border border-amber-200/60 leading-relaxed">
            <AlertTriangle
              className="size-3.5 inline mr-1 -mt-0.5"
              aria-hidden
            />
            {heuristicNotice}
          </p>
        )}
      </div>
    </Card>
  );
}

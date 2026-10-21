'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { AlertTriangle, Info } from 'lucide-react';
import type { AdminEntry, AdminSense } from '@/lib/admin-types';
import type {
  EnrichmentCandidate,
  EnrichmentFieldSelection,
  EnrichmentFieldValues,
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
      <Card className="rounded-xl border border-border/80 bg-surface/90 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Nguồn đề xuất:
            </span>
            <span className="text-xs font-semibold text-foreground">
              {provenance.providerName}
            </span>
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
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-300 font-semibold text-xs'
                : 'font-semibold text-xs'
            }
          >
            {isApproved
              ? 'Giấy phép hợp lệ (Cho phép áp dụng)'
              : 'Chặn áp dụng do bản quyền'}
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
            className={`text-xs p-2 rounded-lg border leading-relaxed ${
              isApproved
                ? 'bg-emerald-50/50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300'
                : 'bg-destructive/10 border-destructive/30 text-destructive font-medium'
            }`}
          >
            {provenance.licenseNotice}
          </p>
        )}
      </Card>

      {/* Field-by-Field Comparison Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
            So sánh dữ liệu & Chọn trường áp dụng
          </h3>
          <span className="text-xs text-text-muted">
            Tick vào các trường bạn muốn ghi đè vào bản nháp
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
          proposedValue={candidate.definitionEn}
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
              ? 'Nguồn từ điển tiếng Anh không cung cấp bản dịch tiếng Việt. Giá trị hiện tại sẽ được giữ nguyên nếu bỏ chọn.'
              : undefined
          }
        >
          <Input
            value={editedValues.meaningVi ?? ''}
            onChange={(e) => onChangeValue('meaningVi', e.target.value)}
            className={inputClass}
            placeholder="Giải nghĩa tiếng Việt..."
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
          proposedValue={candidate.exampleSentence}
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
            placeholder="Bản dịch tiếng Việt của câu ví dụ..."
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
          proposedValue={cefrSuggestion.level}
          isOverwriting={checkOverwrite(
            sense?.cefrLevel,
            editedValues.cefrLevel,
          )}
          heuristicNotice={
            cefrSuggestion.evidenceType === 'HEURISTIC_UNVERIFIED'
              ? 'Gợi ý CEFR này dựa trên heuristic unverified, không phải dữ liệu khảo thí chuẩn. Hãy cân nhắc kỹ trước khi áp dụng.'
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
  field,
  isSelected,
  onToggle,
  currentValue,
  isOverwriting,
  missingNotice,
  heuristicNotice,
  children,
}: ComparisonFieldRowProps) {
  return (
    <Card
      data-field={field}
      className={`p-4 rounded-xl border transition-colors ${
        isSelected
          ? 'border-primary/50 bg-surface shadow-xs'
          : 'border-border/60 bg-muted/20 opacity-80'
      }`}
    >
      <div className="space-y-3">
        {/* Header with Checkbox and Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
          <label className="flex items-center gap-2.5 cursor-pointer text-sm font-bold text-foreground">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={onToggle}
              className="size-4 rounded border-border text-primary focus:ring-primary/30"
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

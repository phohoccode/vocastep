'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  Info,
  Layers,
  Maximize2,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  PageHeading,
  inputClass,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { CEFR_CODES, type CefrCode } from '@/lib/types';
import { translateAdminError } from '../admin-errors';
import type { RowFilterType } from './types';
import { formatBytes, PAGE_SIZE } from './import-logic';
import { useBulkImportStudio } from './use-bulk-import-studio';

export function BulkImportStudio() {
  const {
    fileInputRef,
    draftTopics,
    loadingTopics,
    activeStep,
    setActiveStep,
    format,
    setFormat,
    targetType,
    setTargetType,
    selectedTopicId,
    setSelectedTopicId,
    newTopicTitle,
    newTopicSlug,
    setNewTopicSlug,
    newTopicLevel,
    setNewTopicLevel,
    newTopicDesc,
    setNewTopicDesc,
    provider,
    setProvider,
    attribution,
    setAttribution,
    sourceText,
    setSourceText,
    fileName,
    setFileName,
    fileSize,
    setFileSize,
    inputError,
    setInputError,
    previewData,
    previewError,
    isPreviewing,
    statusFilter,
    setStatusFilter,
    currentPage,
    setCurrentPage,
    isLoadingPages,
    stagingError,
    rowDecisions,
    setRowDecisions,
    confirmSourceRights,
    setConfirmSourceRights,
    confirmCefr,
    setConfirmCefr,
    isCommitModalOpen,
    setIsCommitModalOpen,
    isCommitting,
    commitError,
    setCommitError,
    batchView,
    actionResult,
    retryingRowId,
    retryError,
    isRefreshingBatch,
    lostResponseOp,
    isReconciling,
    reconcileMessage,
    handleSelectExistingTopic,
    handleTitleChange,
    handleFileChange,
    handleLoadSample,
    handleRunPreview,
    handleLoadAllStagedRows,
    activeRows,
    totalFilteredCount,
    totalPages,
    paginatedRows,
    decisionStats,
    handleExecuteCommit,
    handleReconcileStatus,
    handleReplayPendingCommit,
    handleDismissPendingOp,
    handleRetryRow,
    handleRefreshBatch,
    handleReset,
  } = useBulkImportStudio();

  // Commit validation and attempt tracking
  const [commitAttempted, setCommitAttempted] = useState(false);

  // Source view/edit dialog states
  const [isSourceDialogOpen, setIsSourceDialogOpen] = useState(false);
  const [dialogDraftText, setDialogDraftText] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [jsonFormatError, setJsonFormatError] = useState<string | null>(null);

  const handleOpenEditDialog = () => {
    setDialogDraftText(sourceText);
    setJsonFormatError(null);
    setIsCopied(false);
    setIsSourceDialogOpen(true);
  };

  const handleSaveDialogDraft = () => {
    const trimmed = dialogDraftText.trim();
    if (format === 'JSON' && trimmed) {
      try {
        JSON.parse(dialogDraftText);
      } catch (err) {
        setJsonFormatError(
          `Cú pháp JSON chưa hợp lệ: ${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
    }

    setSourceText(dialogDraftText);
    setFileSize(new Blob([dialogDraftText]).size);
    if (inputError) setInputError(null);
    setJsonFormatError(null);
    setIsSourceDialogOpen(false);
  };

  const handlePrettifyJson = () => {
    try {
      if (!dialogDraftText.trim()) return;
      const parsed = JSON.parse(dialogDraftText);
      const pretty = JSON.stringify(parsed, null, 2);
      setDialogDraftText(pretty);
      setJsonFormatError(null);
    } catch (err) {
      setJsonFormatError(
        `Không thể định dạng do lỗi cú pháp JSON: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const handleCopyContent = async () => {
    if (!dialogDraftText) return;
    try {
      await navigator.clipboard.writeText(dialogDraftText);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard write failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <PageHeading step="Content Studio" title="Nhập từ vựng hàng loạt">
          <p>
            Nhập danh sách từ vựng chuẩn hóa từ tệp CSV hoặc JSON theo API Text
            Import đồng bộ.
          </p>
        </PageHeading>

        <div className="flex items-center gap-2">
          <Link
            className={`${secondaryButton} gap-2 shadow-xs`}
            href="/admin/content/batches"
          >
            <Layers aria-hidden className="size-4 text-primary" />
            <span>Theo dõi đợt nhập</span>
          </Link>
          <Link
            className={`${secondaryButton} gap-2 shadow-xs`}
            href="/admin/content"
          >
            <ArrowLeft aria-hidden className="size-4" />
            <span>Về Content Studio</span>
          </Link>
          {activeStep > 1 && (
            <Button
              className={`${secondaryButton} gap-2 shadow-xs`}
              onClick={handleReset}
            >
              <RotateCcw aria-hidden className="size-4" />
              <span>Nhập lô mới</span>
            </Button>
          )}
        </div>
      </div>

      {/* Stepper Indicator */}
      <nav aria-label="Tiến trình nhập hàng loạt" className="w-full">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {[
            { step: 1, label: 'Nguồn & Chủ đề' },
            { step: 2, label: 'Xem trước & Xác thực' },
            { step: 3, label: 'Cam kết & Xác nhận' },
            { step: 4, label: 'Kết quả xử lý' },
          ].map((item) => {
            const isCurrent = activeStep === item.step;
            const isCompleted = activeStep > item.step;
            return (
              <li
                key={item.step}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold transition-all sm:text-sm ${
                  isCurrent
                    ? 'border-primary bg-primary/10 text-primary shadow-xs'
                    : isCompleted
                      ? 'border-border/80 bg-surface text-foreground'
                      : 'border-border/40 bg-surface/40 text-text-muted opacity-70'
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-foreground text-background'
                        : 'bg-muted text-text-muted'
                  }`}
                >
                  {item.step}
                </span>
                <span className="truncate">{item.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Reconciliation / Lost Response Recovery Alert Banner */}
      {lostResponseOp && (
        <Alert className="border-amber-500 bg-amber-50/90 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h4 className="font-bold text-sm flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber-600" />
                Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost
                Response)
              </h4>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Thao tác cam kết với khóa Idempotency{' '}
                <code className="font-mono font-bold bg-amber-200/60 dark:bg-amber-900/50 px-1 rounded">
                  {lostResponseOp.idempotencyKey.slice(0, 8)}...
                </code>{' '}
                đã được gửi đến máy chủ. Phản hồi mạng bị gián đoạn hoặc quá hạn
                thời gian chờ (timeout).
              </p>
              {reconcileMessage && (
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 mt-1">
                  {reconcileMessage}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs h-8 gap-1.5"
                disabled={isReconciling || isCommitting}
                onClick={handleReconcileStatus}
              >
                {isReconciling ? (
                  <RefreshCw className="size-3.5 animate-spin" />
                ) : null}
                <span>Đối soát trạng thái máy chủ</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-amber-600 text-amber-900 hover:bg-amber-100 dark:text-amber-200"
                disabled={isReconciling || isCommitting}
                onClick={handleReplayPendingCommit}
              >
                <span>Gửi lại với cùng khóa</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs text-text-muted hover:text-foreground"
                onClick={handleDismissPendingOp}
              >
                Bỏ qua
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* STEP 1: Configuration & Source Data */}
      {activeStep === 1 && (
        <div className="space-y-6">
          {/* Top Form Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Format & Target Configuration */}
            <Card className="space-y-5 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
              <div className="border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground">
                  1. Cấu hình định dạng & Chủ đề đích
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Thiết lập chuẩn nạp và gắn từ vựng vào một chủ đề DRAFT duy
                  nhất.
                </p>
              </div>

              {/* Format selection */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-foreground">
                  Định dạng tệp nguồn (Format)
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={format === 'CSV' ? 'default' : 'outline'}
                    className={`justify-center gap-2.5 h-11 text-xs font-semibold ${
                      format === 'CSV'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => {
                      if (format !== 'CSV') {
                        setFormat('CSV');
                        setFileName('');
                        setFileSize(0);
                        setSourceText('');
                        setInputError(null);
                      }
                    }}
                  >
                    <FileSpreadsheet className="size-4" />
                    <span>CSV</span>
                  </Button>

                  <Button
                    type="button"
                    variant={format === 'JSON' ? 'default' : 'outline'}
                    className={`justify-center gap-2.5 h-11 text-xs font-semibold ${
                      format === 'JSON'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => {
                      if (format !== 'JSON') {
                        setFormat('JSON');
                        setFileName('');
                        setFileSize(0);
                        setSourceText('');
                        setInputError(null);
                      }
                    }}
                  >
                    <FileText className="size-4" />
                    <span>JSON</span>
                  </Button>
                </div>
              </div>

              {/* Target Type selection */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-foreground">
                  Mục tiêu nạp (Target Topic)
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={targetType === 'NEW_TOPIC' ? 'default' : 'outline'}
                    className={`justify-center gap-2.5 h-11 text-xs font-semibold ${
                      targetType === 'NEW_TOPIC'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => setTargetType('NEW_TOPIC')}
                  >
                    <FolderPlus className="size-4" />
                    <span>Tạo chủ đề DRAFT mới</span>
                  </Button>

                  <Button
                    type="button"
                    variant={
                      targetType === 'EXISTING_TOPIC' ? 'default' : 'outline'
                    }
                    className={`justify-center gap-2.5 h-11 text-xs font-semibold ${
                      targetType === 'EXISTING_TOPIC'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={handleSelectExistingTopic}
                  >
                    <FolderOpen className="size-4" />
                    <span>Chủ đề DRAFT có sẵn</span>
                  </Button>
                </div>
              </div>

              {/* New Topic Fields */}
              {targetType === 'NEW_TOPIC' ? (
                <div className="space-y-3.5 rounded-xl border border-border/70 bg-muted/20 p-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="new-topic-title"
                      className="text-xs font-medium text-foreground"
                    >
                      Tên chủ đề mới *
                    </Label>
                    <Input
                      id="new-topic-title"
                      className={`${inputClass} text-xs`}
                      value={newTopicTitle}
                      onChange={(e) => handleTitleChange(e.target.value)}
                      placeholder="Ví dụ: Từ vựng giao tiếp A1"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="new-topic-slug"
                        className="text-xs font-medium text-foreground"
                      >
                        Slug (Định danh URL) *
                      </Label>
                      <Input
                        id="new-topic-slug"
                        className={`${inputClass} text-xs font-mono`}
                        value={newTopicSlug}
                        onChange={(e) => setNewTopicSlug(e.target.value)}
                        placeholder="tu-vung-giao-tiep-a1"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="new-topic-level"
                        className="text-xs font-medium text-foreground"
                      >
                        Cấp độ CEFR mục tiêu *
                      </Label>
                      <NativeSelect
                        id="new-topic-level"
                        className="h-9 text-xs"
                        value={newTopicLevel}
                        onChange={(e) =>
                          setNewTopicLevel(e.target.value as CefrCode)
                        }
                      >
                        {CEFR_CODES.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="new-topic-desc"
                      className="text-xs font-medium text-foreground"
                    >
                      Mô tả chủ đề
                    </Label>
                    <Input
                      id="new-topic-desc"
                      className={`${inputClass} text-xs`}
                      value={newTopicDesc}
                      onChange={(e) => setNewTopicDesc(e.target.value)}
                      placeholder="Mô tả ngắn gọn về chủ đề..."
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-4">
                  <Label
                    htmlFor="select-draft-topic"
                    className="text-xs font-medium text-foreground"
                  >
                    Chọn chủ đề DRAFT *
                  </Label>
                  {loadingTopics ? (
                    <div className="flex items-center gap-2 text-xs text-text-muted py-2">
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Đang tải danh sách chủ đề DRAFT...</span>
                    </div>
                  ) : draftTopics.length === 0 ? (
                    <Alert className="border-amber-500/30 bg-amber-50/50 text-amber-900 text-xs py-2 dark:bg-amber-950/20 dark:text-amber-200">
                      Chưa có chủ đề DRAFT nào trong hệ thống. Vui lòng chọn
                      &quot;Tạo chủ đề DRAFT mới&quot;.
                    </Alert>
                  ) : (
                    <NativeSelect
                      id="select-draft-topic"
                      className="h-10 text-xs"
                      value={selectedTopicId}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                    >
                      {draftTopics.map((topic) => (
                        <option key={topic.id} value={topic.id}>
                          {topic.title} ({topic.cefrLevel}) — {topic.slug}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </div>
              )}
            </Card>

            {/* Source Declaration & Legal Constraints */}
            <Card className="space-y-5 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
              <div className="border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground">
                  2. Khai báo bản quyền nguồn (Source Rights)
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Chỉ hỗ trợ nội dung tự biên soạn (Self-authored). Không hỗ trợ
                  tự ý trích xuất URL hoặc bên thứ ba.
                </p>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="source-provider"
                    className="text-xs font-medium text-foreground"
                  >
                    Tác giả / Đơn vị cung cấp nội dung (Provider) *
                  </Label>
                  <Input
                    id="source-provider"
                    className={`${inputClass} text-xs`}
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder="VocaStep Editorial Team"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="source-attribution"
                    className="text-xs font-medium text-foreground"
                  >
                    Ghi chú bản quyền / Nguồn gốc biên soạn (Attribution)
                  </Label>
                  <Input
                    id="source-attribution"
                    className={`${inputClass} text-xs`}
                    value={attribution}
                    onChange={(e) => setAttribution(e.target.value)}
                    placeholder="Nội dung biên soạn nội bộ cho chương trình đào tạo..."
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 space-y-2 text-xs text-text-muted">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  <span>Quy định an toàn & Chất lượng biên tập</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                  <li>
                    Tối đa <strong>2 MiB</strong> cho tệp nguồn, tối đa{' '}
                    <strong>1.000 dòng dữ liệu</strong>.
                  </li>
                  <li>
                    Định dạng CSV cho phép tối đa <strong>9 cột hợp lệ</strong>:
                    headword, meaningVi, cefrLevel (bắt buộc) cùng ipa,
                    partOfSpeech, definitionEn, exampleSentence,
                    exampleTranslationVi, clientRowId.
                  </li>
                  <li>
                    Từ vựng nạp vào ở trạng thái <strong>DRAFT</strong> và chưa
                    có media. Cần vượt qua Publication Gate trước khi xuất bản.
                  </li>
                </ul>
              </div>
            </Card>
          </div>

          {/* Source Data Input Area */}
          <Card className="space-y-4 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  3. Dữ liệu từ vựng nguồn ({format})
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Tải lên tệp từ máy tính hoặc dán trực tiếp nội dung văn bản
                  bên dưới.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-medium gap-1.5"
                  onClick={() => handleLoadSample(format)}
                >
                  <Info className="size-3.5" />
                  <span>Nạp dữ liệu mẫu thử nghiệm</span>
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-medium gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className="size-3.5" />
                  <span>Chọn tệp {format}...</span>
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={
                    format === 'CSV'
                      ? '.csv,text/csv'
                      : '.json,application/json'
                  }
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
            </div>

            {/* Input Error Banner */}
            {inputError && (
              <Alert className="border-destructive/40 bg-destructive/10 text-destructive text-xs py-2.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{inputError}</span>
                </div>
              </Alert>
            )}

            {/* If file is uploaded or data is present */}
            {Boolean(fileName || sourceText.trim()) ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 transition-all">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
                        {format === 'CSV' ? (
                          <FileSpreadsheet className="size-5" />
                        ) : (
                          <FileCode2 className="size-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground truncate max-w-[260px] sm:max-w-md">
                            {fileName || `Dữ liệu văn bản trực tiếp`}
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold uppercase text-primary border-primary/30"
                          >
                            {format}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                          <span>{formatBytes(fileSize || new Blob([sourceText]).size)}</span>
                          <span>•</span>
                          <span>
                            ~{sourceText ? sourceText.split('\n').length.toLocaleString() : 0} dòng
                          </span>
                          <span>•</span>
                          <span>{sourceText.length.toLocaleString()} ký tự</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs font-semibold gap-1.5 border-primary/40 text-primary hover:bg-primary/10 hover:border-primary shadow-2xs"
                        onClick={handleOpenEditDialog}
                      >
                        <Pencil className="size-3.5" />
                        <span>Xem & Chỉnh sửa</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-xs text-text-muted hover:text-destructive"
                        onClick={() => {
                          setFileName('');
                          setFileSize(0);
                          setSourceText('');
                        }}
                      >
                        <Trash2 className="size-3.5 text-destructive/70" />
                        <span>Gỡ bỏ</span>
                      </Button>
                    </div>
                  </div>

                  {/* Compact Snippet Preview */}
                  <div
                    role="button"
                    tabIndex={0}
                    className="relative mt-3 rounded-lg border border-border/70 bg-surface/90 p-3 font-mono text-xs text-foreground/80 overflow-hidden max-h-24 select-none cursor-pointer hover:border-primary/50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40"
                    onClick={handleOpenEditDialog}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenEditDialog();
                      }
                    }}
                    title="Bấm để mở hộp thoại xem và chỉnh sửa toàn bộ nội dung"
                  >
                    <pre className="line-clamp-3 whitespace-pre-wrap text-[11px] leading-relaxed text-text-muted">
                      {sourceText.slice(0, 400)}
                    </pre>
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface via-surface/85 to-transparent flex items-end justify-center pb-1">
                      <span className="text-[11px] font-medium text-primary flex items-center gap-1.5">
                        <Eye className="size-3" />
                        <span>Bấm để xem và chỉnh sửa toàn bộ file</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Hidden DOM textarea for form automation / test assertions */}
                <Textarea
                  className="sr-only"
                  aria-hidden="true"
                  tabIndex={-1}
                  placeholder={
                    format === 'CSV'
                      ? 'headword,meaningVi,cefrLevel,ipa,partOfSpeech\napple,quả táo,A1,/ˈæp.əl/,noun\nbanana,quả chuối,A1,/bəˈnæn.ə/,noun'
                      : '[\n  {\n    "headword": "apple",\n    "meaningVi": "quả táo",\n    "cefrLevel": "A1"\n  }\n]'
                  }
                  value={sourceText}
                  readOnly
                />
              </div>
            ) : (
              /* When no file is uploaded and no text is typed yet */
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-text-muted">
                  <span>Nhập hoặc dán nội dung văn bản trực tiếp:</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs text-primary gap-1 px-1.5 hover:bg-primary/10"
                    onClick={handleOpenEditDialog}
                  >
                    <Maximize2 className="size-3" />
                    <span>Mở hộp thoại soạn thảo</span>
                  </Button>
                </div>

                <Textarea
                  style={{ fieldSizing: 'fixed' }}
                  className="font-mono text-xs leading-relaxed h-32 max-h-40 resize-y overflow-y-auto [field-sizing:fixed]"
                  placeholder={
                    format === 'CSV'
                      ? 'headword,meaningVi,cefrLevel,ipa,partOfSpeech\napple,quả táo,A1,/ˈæp.əl/,noun\nbanana,quả chuối,A1,/bəˈnæn.ə/,noun'
                      : '[\n  {\n    "headword": "apple",\n    "meaningVi": "quả táo",\n    "cefrLevel": "A1"\n  }\n]'
                  }
                  value={sourceText}
                  onChange={(e) => {
                    setSourceText(e.target.value);
                    setFileSize(new Blob([e.target.value]).size);
                    if (inputError) setInputError(null);
                  }}
                />

                <div className="flex items-center justify-between text-[11px] text-text-muted px-1">
                  <span>
                    Độ dài: {sourceText.length} ký tự ({formatBytes(fileSize)} /
                    tối đa 2 MiB)
                  </span>
                  <span>
                    {format === 'CSV'
                      ? 'Hỗ trợ UTF-8 với hoặc không có BOM'
                      : 'Mảng JSON hợp lệ'}
                  </span>
                </div>
              </div>
            )}

            {/* Preview Action Button */}
            <div className="flex items-center justify-between pt-3 border-t border-border/50">
              <span className="text-xs text-text-muted hidden sm:inline">
                Kiểm tra tính hợp lệ dữ liệu và CEFR trước khi cam kết nạp.
              </span>
              <Button
                className={`${primaryButton} gap-2 ml-auto`}
                disabled={isPreviewing}
                onClick={handleRunPreview}
              >
                {isPreviewing ? (
                  <RefreshCw className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span>Kiểm tra xem trước</span>
              </Button>
            </div>
          </Card>

          {/* Preview Execution Error */}
          {Boolean(previewError) && <AdminErrorDisplay error={previewError} />}
        </div>
      )}

      {/* STEP 2: Preview & Validation Feedback */}
      {activeStep === 2 && previewData && (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Tổng số dòng
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {previewData.summary.total}
              </p>
            </Card>

            <Card className="rounded-2xl border-emerald-500/30 bg-emerald-50/50 p-4 shadow-xs dark:bg-emerald-950/20">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Hợp lệ (Ready)
              </span>
              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                {previewData.summary.valid}
              </p>
            </Card>

            <Card className="rounded-2xl border-amber-500/30 bg-amber-50/50 p-4 shadow-xs dark:bg-amber-950/20">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Cảnh báo (Warnings)
              </span>
              <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
                {previewData.summary.warnings}
              </p>
            </Card>

            <Card className="rounded-2xl border-destructive/30 bg-destructive/10 p-4 shadow-xs">
              <span className="text-xs font-medium text-destructive">
                Lỗi chặn nạp (Invalid)
              </span>
              <p className="text-2xl font-black text-destructive mt-1">
                {previewData.summary.invalid}
              </p>
            </Card>

            <Card className="rounded-2xl border-indigo-500/30 bg-indigo-50/50 p-4 shadow-xs dark:bg-indigo-950/20">
              <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Trùng lặp (Duplicates)
              </span>
              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">
                {previewData.summary.duplicates}
              </p>
            </Card>
          </div>

          {/* Staging status or error */}
          {Boolean(stagingError) && <AdminErrorDisplay error={stagingError} />}

          {/* Truncated notice banner with manual pagination load button */}
          {(previewData.summary.total > 50 || previewData.truncated) && (
            <Alert className="border-primary/40 bg-primary/5 text-foreground py-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Info className="size-4 text-primary shrink-0" />
                  <span>
                    Tệp chứa <strong>{previewData.summary.total} dòng</strong>.
                    Đã tải <strong>{activeRows.length} dòng</strong> vào bộ nhớ
                    kiểm duyệt.
                  </span>
                </div>
                {activeRows.length < previewData.summary.total && (
                  <Button
                    size="sm"
                    className="h-8 text-xs font-medium shrink-0 bg-primary text-primary-foreground"
                    disabled={isLoadingPages}
                    onClick={() => handleLoadAllStagedRows()}
                  >
                    {isLoadingPages ? (
                      <RefreshCw className="size-3.5 animate-spin mr-1" />
                    ) : null}
                    <span>Tải tất cả {previewData.summary.total} dòng</span>
                  </Button>
                )}
              </div>
            </Alert>
          )}

          {/* Filter Pills Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `Tất cả (${activeRows.length})` },
                { id: 'READY', label: `Hợp lệ (${previewData.summary.valid})` },
                {
                  id: 'NEEDS_REVIEW',
                  label: `Cần xem xét (${activeRows.filter((r) => r.status === 'NEEDS_REVIEW').length})`,
                },
                {
                  id: 'INVALID',
                  label: `Lỗi (${previewData.summary.invalid})`,
                },
                {
                  id: 'DUPLICATE',
                  label: `Trùng lặp (${previewData.summary.duplicates})`,
                },
              ].map((pill) => (
                <Button
                  key={pill.id}
                  size="sm"
                  variant={statusFilter === pill.id ? 'default' : 'outline'}
                  className="h-8 text-xs font-medium"
                  onClick={() => {
                    setStatusFilter(pill.id as RowFilterType);
                    setCurrentPage(1);
                  }}
                >
                  {pill.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                Trang {currentPage} / {totalPages} ({totalFilteredCount} dòng
                lọc)
              </Badge>
            </div>
          </div>

          {/* Staging Preview Table */}
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-surface shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-border/60 bg-muted/40 font-semibold text-text-muted">
                  <tr>
                    <th className="p-3 w-12 text-center">#</th>
                    <th className="p-3">Từ vựng (Headword)</th>
                    <th className="p-3">Nghĩa tiếng Việt</th>
                    <th className="p-3 w-20">CEFR</th>
                    <th className="p-3">Từ loại / IPA</th>
                    <th className="p-3">Chẩn đoán & Trạng thái</th>
                    <th className="p-3 w-36">Quyết định nạp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {paginatedRows.map((row) => {
                    const hasError = row.diagnostics.some(
                      (d) => d.severity === 'ERROR',
                    );
                    const decision =
                      rowDecisions[row.rowNumber]?.action ?? 'CREATE';

                    return (
                      <tr
                        key={row.rowNumber}
                        className={`transition-colors ${
                          hasError
                            ? 'bg-destructive/5'
                            : row.status === 'NEEDS_REVIEW'
                              ? 'bg-amber-50/30 dark:bg-amber-950/10'
                              : 'hover:bg-muted/20'
                        }`}
                      >
                        <td className="p-3 text-center font-mono font-medium text-text-muted">
                          {row.rowNumber}
                        </td>

                        <td className="p-3">
                          <span className="font-bold text-foreground text-sm">
                            {row.candidate.headword || (
                              <em className="text-destructive font-normal">
                                [Trống]
                              </em>
                            )}
                          </span>
                        </td>

                        <td className="p-3 text-foreground font-medium">
                          {row.candidate.meaningVi || (
                            <em className="text-destructive font-normal">
                              [Chưa có nghĩa]
                            </em>
                          )}
                        </td>

                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px]"
                          >
                            {row.candidate.cefrLevel || '—'}
                          </Badge>
                        </td>

                        <td className="p-3 text-text-muted">
                          <div>
                            {row.candidate.partOfSpeech && (
                              <span className="font-semibold text-foreground">
                                {row.candidate.partOfSpeech}
                              </span>
                            )}
                            {row.candidate.ipa && (
                              <span className="font-mono ml-1.5 text-[11px]">
                                {row.candidate.ipa}
                              </span>
                            )}
                          </div>
                          {row.candidate.exampleSentence && (
                            <p className="text-[11px] italic text-text-muted/80 truncate max-w-xs mt-0.5">
                              &ldquo;{row.candidate.exampleSentence}&rdquo;
                            </p>
                          )}
                        </td>

                        <td className="p-3">
                          <div className="space-y-1">
                            {row.status === 'READY' && (
                              <Badge
                                variant="outline"
                                className="border-emerald-500/40 bg-emerald-50 text-emerald-700 text-[10px] dark:bg-emerald-950/30 dark:text-emerald-400"
                              >
                                Hợp lệ
                              </Badge>
                            )}

                            {row.diagnostics.map((diag, idx) => (
                              <div
                                key={idx}
                                className={`flex items-start gap-1 text-[11px] leading-tight ${
                                  diag.severity === 'ERROR'
                                    ? 'text-destructive font-semibold'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {diag.severity === 'ERROR' ? (
                                  <XCircle className="size-3 shrink-0 mt-0.5 text-destructive" />
                                ) : (
                                  <AlertTriangle className="size-3 shrink-0 mt-0.5 text-amber-600" />
                                )}
                                <span>
                                  {diag.field && (
                                    <code className="font-mono font-semibold text-[10px] mr-1 text-muted-foreground">
                                      [{diag.field}]
                                    </code>
                                  )}
                                  <code className="font-mono font-bold">
                                    [{diag.code}]
                                  </code>{' '}
                                  {diag.message}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="p-3">
                          {hasError ? (
                            <Badge
                              variant="secondary"
                              className="text-text-muted text-[11px]"
                            >
                              Tự động bỏ qua (SKIP)
                            </Badge>
                          ) : (
                            <NativeSelect
                              className="h-8 text-xs font-medium"
                              value={decision}
                              onChange={(e) => {
                                const newAction = e.target.value as
                                  'CREATE' | 'REUSE' | 'SKIP';
                                setRowDecisions((prev) => ({
                                  ...prev,
                                  [row.rowNumber]: { action: newAction },
                                }));
                              }}
                            >
                              <option value="CREATE">Tạo mới (CREATE)</option>
                              {'existing' in row &&
                                row.existing &&
                                row.existing.senseIds &&
                                row.existing.senseIds.length > 0 && (
                                  <option value="REUSE">
                                    Tái sử dụng (REUSE)
                                  </option>
                                )}
                              <option value="SKIP">Bỏ qua (SKIP)</option>
                            </NativeSelect>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-3 gap-3">
                <div className="text-xs text-text-muted font-medium">
                  Hiển thị dòng {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, totalFilteredCount)} trên
                  tổng số {totalFilteredCount} dòng
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2.5 font-medium"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    Trang trước
                  </Button>
                  <span className="text-xs font-semibold px-2">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2.5 font-medium"
                    disabled={currentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Step 2 Bottom Navigation */}
          <div className="space-y-3 border-t border-border/60 pt-4">
            {decisionStats.create + decisionStats.reuse > 100 && (
              <div
                role="status"
                className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 px-3.5 py-2.5 rounded-xl border border-amber-500/30"
              >
                <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Đang chọn <strong>{decisionStats.create + decisionStats.reuse} dòng</strong> (vượt giới hạn tối đa 100 dòng cho mỗi lần cam kết). Vui lòng chuyển bớt các dòng sang <strong>Bỏ qua (SKIP)</strong> trước khi tiếp tục.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <Button
                className={`${secondaryButton} gap-2`}
                onClick={() => setActiveStep(1)}
              >
                <ArrowLeft className="size-4" />
                <span>Chỉnh sửa cấu hình & tệp nguồn</span>
              </Button>

              <Button
                className={`${primaryButton} gap-2`}
                disabled={decisionStats.create === 0 && decisionStats.reuse === 0}
                onClick={() => {
                  setConfirmSourceRights(false);
                  setConfirmCefr(false);
                  setCommitError(null);
                  setCommitAttempted(false);
                  setIsCommitModalOpen(true);
                }}
              >
                <span>
                  Tiến hành xác nhận nạp (
                  {decisionStats.create + decisionStats.reuse} dòng)
                </span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Confirmation Dialog */}
      <Dialog
        open={isCommitModalOpen}
        onOpenChange={(next) => {
          if (!isCommitting) {
            setIsCommitModalOpen(next);
            if (!next) {
              setCommitAttempted(false);
            }
          }
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border-border/80 bg-surface p-6 shadow-card focus:outline-none">
          <DialogTitle className="text-lg font-bold text-foreground">
            Xác nhận nạp nội dung theo lô
          </DialogTitle>
          <DialogDescription className="text-xs text-text-muted">
            Vui lòng đối soát lại số lượng dòng và xác nhận các cam kết biên tập
            trước khi máy chủ thực thi giao dịch.
          </DialogDescription>

          {Boolean(commitError) && (
            <div className="my-2">
              <AdminErrorDisplay
                error={commitError}
                onReturnToPreview={() => {
                  setIsCommitModalOpen(false);
                  setActiveStep(2);
                }}
                onFocusControl={(id) => {
                  document.getElementById(id)?.focus();
                }}
              />
            </div>
          )}

          <div className="space-y-4 my-3 text-xs">
            {/* Target Topic Info Box */}
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-1.5">
              <div className="font-semibold text-foreground text-sm">
                {targetType === 'NEW_TOPIC'
                  ? `Chủ đề mới: ${newTopicTitle}`
                  : `Chủ đề đích: ${draftTopics.find((t) => t.id === selectedTopicId)?.title || selectedTopicId}`}
              </div>
              <div className="flex items-center gap-3 text-text-muted">
                <span>
                  CEFR mục tiêu:{' '}
                  <strong>
                    {targetType === 'NEW_TOPIC'
                      ? newTopicLevel
                      : draftTopics.find((t) => t.id === selectedTopicId)
                          ?.cefrLevel}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Trạng thái:{' '}
                  <Badge variant="outline" className="text-[10px]">
                    DRAFT
                  </Badge>
                </span>
              </div>
            </div>

            {/* Counts breakdown across all rows */}
            <div className="space-y-2">
              <div
                className={`grid grid-cols-3 gap-2 text-center p-2 rounded-xl transition-colors ${
                  decisionStats.create + decisionStats.reuse > 100 ||
                  Boolean(
                    commitError &&
                      translateAdminError(commitError).fieldErrors['decisions'],
                  )
                    ? 'border-2 border-destructive/50 bg-destructive/5'
                    : ''
                }`}
              >
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 p-2.5 dark:bg-emerald-950/20">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                    Tạo mới (CREATE)
                  </span>
                  <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                    {decisionStats.create} dòng
                  </p>
                </div>

                <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-2.5 dark:bg-indigo-950/20">
                  <span className="text-[11px] text-indigo-700 dark:text-indigo-400 font-medium">
                    Tái sử dụng (REUSE)
                  </span>
                  <p className="text-lg font-black text-indigo-700 dark:text-indigo-400">
                    {decisionStats.reuse} dòng
                  </p>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5">
                  <span className="text-[11px] text-text-muted font-medium">
                    Bỏ qua (SKIP)
                  </span>
                  <p className="text-lg font-black text-foreground">
                    {decisionStats.skip} dòng
                  </p>
                </div>
              </div>

              {(decisionStats.create + decisionStats.reuse > 100 ||
                Boolean(
                  commitError &&
                    translateAdminError(commitError).fieldErrors['decisions'],
                )) && (
                <div
                  id="commit-counts-error"
                  role="alert"
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-4 shrink-0 text-destructive" />
                    <span>
                      <strong>Vượt giới hạn:</strong> Đang chọn{' '}
                      <strong>
                        {decisionStats.create + decisionStats.reuse} dòng
                      </strong>{' '}
                      (tối đa 100 dòng cho mỗi lần nạp).
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs border-destructive/40 text-destructive hover:bg-destructive/15 shrink-0 gap-1"
                    onClick={() => {
                      setIsCommitModalOpen(false);
                      setActiveStep(2);
                    }}
                  >
                    <ArrowLeft className="size-3" />
                    <span>Quay lại bước Xem trước để sửa</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Publication Warning Disclaimer */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-50/50 p-3 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
              <strong>Lưu ý về kiểm duyệt xuất bản: </strong>
              Việc nhập thành công từ vựng DRAFT chưa bao gồm hình ảnh và âm
              thanh. Chủ đề vẫn cần được bổ sung media và vượt qua kiểm tra chất
              lượng (Publication Gate) trước khi học viên có thể học.
            </div>

            {/* Checkboxes for Commitments */}
            <div className="space-y-3 pt-2 border-t border-border/60">
              <div className="space-y-1">
                <label
                  htmlFor="confirm-source-rights-checkbox"
                  className={`flex items-start gap-2.5 cursor-pointer text-xs font-medium ${
                    !confirmSourceRights &&
                    (commitAttempted ||
                      Boolean(
                        commitError &&
                          translateAdminError(commitError).fieldErrors[
                            'confirmSourceRights'
                          ],
                      ))
                      ? 'text-destructive font-semibold'
                      : 'text-foreground'
                  }`}
                >
                  <input
                    type="checkbox"
                    id="confirm-source-rights-checkbox"
                    aria-invalid={
                      !confirmSourceRights &&
                      (commitAttempted ||
                        Boolean(
                          commitError &&
                            translateAdminError(commitError).fieldErrors[
                              'confirmSourceRights'
                            ],
                        ))
                    }
                    aria-describedby={
                      !confirmSourceRights &&
                      (commitAttempted ||
                        Boolean(
                          commitError &&
                            translateAdminError(commitError).fieldErrors[
                              'confirmSourceRights'
                            ],
                        ))
                        ? 'confirm-source-rights-error'
                        : undefined
                    }
                    className="mt-0.5 size-4 rounded border-border text-primary focus:ring-primary"
                    checked={confirmSourceRights}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setConfirmSourceRights(next);
                      if (next && confirmCefr && commitError) {
                        const err = translateAdminError(commitError);
                        if (
                          err.fieldErrors['confirmSourceRights'] ||
                          err.fieldErrors['confirmCefr'] ||
                          err.title.includes('cam kết')
                        ) {
                          setCommitError(null);
                        }
                      }
                    }}
                  />
                  <span>
                    Tôi cam kết nội dung trên là tự biên soạn (Self-authored) và
                    tuân thủ chính sách bản quyền VocaStep.
                  </span>
                </label>
                {!confirmSourceRights &&
                  (commitAttempted ||
                    Boolean(
                      commitError &&
                        translateAdminError(commitError).fieldErrors[
                          'confirmSourceRights'
                        ],
                    )) && (
                    <p
                      id="confirm-source-rights-error"
                      role="alert"
                      className="text-[11px] text-destructive font-medium pl-6.5 flex items-center gap-1.5"
                    >
                      <AlertTriangle className="size-3 shrink-0" />
                      <span>
                        Vui lòng tích chọn cam kết bản quyền tự biên soạn.
                      </span>
                    </p>
                  )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="confirm-cefr-checkbox"
                  className={`flex items-start gap-2.5 cursor-pointer text-xs font-medium ${
                    !confirmCefr &&
                    (commitAttempted ||
                      Boolean(
                        commitError &&
                          translateAdminError(commitError).fieldErrors[
                            'confirmCefr'
                          ],
                      ))
                      ? 'text-destructive font-semibold'
                      : 'text-foreground'
                  }`}
                >
                  <input
                    type="checkbox"
                    id="confirm-cefr-checkbox"
                    aria-invalid={
                      !confirmCefr &&
                      (commitAttempted ||
                        Boolean(
                          commitError &&
                            translateAdminError(commitError).fieldErrors[
                              'confirmCefr'
                            ],
                        ))
                    }
                    aria-describedby={
                      !confirmCefr &&
                      (commitAttempted ||
                        Boolean(
                          commitError &&
                            translateAdminError(commitError).fieldErrors[
                              'confirmCefr'
                            ],
                        ))
                        ? 'confirm-cefr-error'
                        : undefined
                    }
                    className="mt-0.5 size-4 rounded border-border text-primary focus:ring-primary"
                    checked={confirmCefr}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setConfirmCefr(next);
                      if (next && confirmSourceRights && commitError) {
                        const err = translateAdminError(commitError);
                        if (
                          err.fieldErrors['confirmSourceRights'] ||
                          err.fieldErrors['confirmCefr'] ||
                          err.title.includes('cam kết')
                        ) {
                          setCommitError(null);
                        }
                      }
                    }}
                  />
                  <span>
                    Tôi xác nhận các từ vựng đúng cấp độ CEFR và các trường dữ
                    liệu đã được đối soát chính xác.
                  </span>
                </label>
                {!confirmCefr &&
                  (commitAttempted ||
                    Boolean(
                      commitError &&
                        translateAdminError(commitError).fieldErrors[
                          'confirmCefr'
                        ],
                    )) && (
                    <p
                      id="confirm-cefr-error"
                      role="alert"
                      className="text-[11px] text-destructive font-medium pl-6.5 flex items-center gap-1.5"
                    >
                      <AlertTriangle className="size-3 shrink-0" />
                      <span>
                        Vui lòng xác nhận đối soát từ vựng đúng cấp độ CEFR.
                      </span>
                    </p>
                  )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border/50">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-11"
              disabled={isCommitting}
              onClick={() => {
                setIsCommitModalOpen(false);
                setCommitAttempted(false);
              }}
            >
              Hủy bỏ
            </Button>

            <Button
              className={`${primaryButton} text-xs gap-1.5`}
              disabled={
                !confirmSourceRights ||
                !confirmCefr ||
                isCommitting ||
                decisionStats.create + decisionStats.reuse > 100
              }
              onClick={() => {
                setCommitAttempted(true);
                if (
                  !confirmSourceRights ||
                  !confirmCefr ||
                  decisionStats.create + decisionStats.reuse > 100
                ) {
                  return;
                }
                handleExecuteCommit();
              }}
            >
              {isCommitting ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" />
                  <span>Đang ghi dữ liệu...</span>
                </>
              ) : (
                <span>Xác nhận & Nạp dữ liệu</span>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* STEP 4: Batch Execution Results & Status */}
      {activeStep === 4 && (batchView || actionResult) && (
        <div className="space-y-6">
          {Boolean(retryError) && (
            <div className="space-y-3">
              <AdminErrorDisplay error={retryError} />
            </div>
          )}

          {/* Result Status Banner */}
          {batchView?.status === 'SUCCEEDED' ? (
            <Alert className="border-emerald-500/40 bg-emerald-50/70 text-emerald-950 dark:bg-emerald-950/20 dark:text-emerald-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="size-6 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h3 className="text-base font-bold">
                      Nhập dữ liệu thành công hoàn toàn!
                    </h3>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      Mọi dòng được chọn đã được chuyển hóa thành các bản ghi
                      DRAFT trong hệ thống.
                    </p>
                  </div>
                </div>
                <Badge className="bg-emerald-600 text-white font-mono">
                  SUCCEEDED
                </Badge>
              </div>
            </Alert>
          ) : batchView?.status === 'PARTIAL_FAILED' ? (
            <Alert className="border-amber-500/40 bg-amber-50/70 text-amber-950 dark:bg-amber-950/20 dark:text-amber-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="size-6 text-amber-600 dark:text-amber-400" />
                  <div>
                    <h3 className="text-base font-bold">
                      Nhập dữ liệu thành công một phần (Partial Success)
                    </h3>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Một số dòng đã lưu thành công, các dòng lỗi tạm thời có
                      thể được thử lại bên dưới.
                    </p>
                  </div>
                </div>
                <Badge className="bg-amber-600 text-white font-mono">
                  PARTIAL_FAILED
                </Badge>
              </div>
            </Alert>
          ) : batchView?.status === 'RUNNING' ? (
            <Alert className="border-primary/40 bg-primary/10 text-primary">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <RefreshCw className="size-6 animate-spin text-primary" />
                  <div>
                    <h3 className="text-base font-bold">
                      Đang xử lý lô dữ liệu trên máy chủ...
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Hệ thống đang tiến hành cam kết các dòng từ vựng. Bấm
                      &quot;Làm mới trạng thái&quot; để theo dõi tiến độ.
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="border-primary text-primary font-mono"
                >
                  RUNNING
                </Badge>
              </div>
            </Alert>
          ) : (
            <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <XCircle className="size-6 text-destructive" />
                  <div>
                    <h3 className="text-base font-bold">Lô xử lý thất bại</h3>
                    <p className="text-xs opacity-90">
                      Gặp lỗi trong quá trình ghi dữ liệu dòng. Xem chi tiết
                      chẩn đoán bên dưới.
                    </p>
                  </div>
                </div>
                <Badge variant="destructive" className="font-mono">
                  FAILED
                </Badge>
              </div>
            </Alert>
          )}

          {/* Counters Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Tổng số dòng
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {batchView?.counts.totalRows ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-emerald-500/30 bg-emerald-50/50 p-4 shadow-xs dark:bg-emerald-950/20">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Đã tạo DRAFT
              </span>
              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                {batchView?.counts.COMMITTED_DRAFT ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-indigo-500/30 bg-indigo-50/50 p-4 shadow-xs dark:bg-indigo-950/20">
              <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Đã tái sử dụng
              </span>
              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">
                {batchView?.counts.REUSED ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Đã bỏ qua
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {batchView?.counts.SKIPPED ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-destructive/30 bg-destructive/10 p-4 shadow-xs">
              <span className="text-xs font-medium text-destructive">
                Thất bại
              </span>
              <p className="text-2xl font-black text-destructive mt-1">
                {batchView?.counts.FAILED ?? 0}
              </p>
            </Card>
          </div>

          {/* Action Results Table */}
          {actionResult &&
            actionResult.rows &&
            actionResult.rows.length > 0 && (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-surface shadow-xs">
                <div className="border-b border-border/60 bg-muted/30 p-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">
                    Bảng kết quả từng dòng ({actionResult.rows.length} dòng)
                  </h3>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs font-medium gap-1.5"
                    disabled={isRefreshingBatch}
                    onClick={handleRefreshBatch}
                  >
                    <RefreshCw
                      className={`size-3.5 ${isRefreshingBatch ? 'animate-spin' : ''}`}
                    />
                    <span>Làm mới trạng thái</span>
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="border-b border-border/60 bg-muted/40 font-semibold text-text-muted">
                      <tr>
                        <th className="p-3 w-12 text-center">#</th>
                        <th className="p-3 w-36">Trạng thái kết quả</th>
                        <th className="p-3">Thông tin bản ghi / Chẩn đoán</th>
                        <th className="p-3 w-28 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {actionResult.rows.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/20">
                          <td className="p-3 text-center font-mono font-medium text-text-muted">
                            {row.rowNumber}
                          </td>

                          <td className="p-3">
                            {row.status === 'COMMITTED_DRAFT' ? (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                COMMITTED_DRAFT
                              </Badge>
                            ) : row.status === 'REUSED' ? (
                              <Badge className="bg-indigo-600 text-white text-[10px]">
                                REUSED
                              </Badge>
                            ) : row.status === 'SKIPPED' ? (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                SKIPPED
                              </Badge>
                            ) : (
                              <Badge
                                variant="destructive"
                                className="text-[10px]"
                              >
                                FAILED
                              </Badge>
                            )}
                          </td>

                          <td className="p-3">
                            {row.result && (
                              <div className="space-y-0.5 text-[11px] text-text-muted font-mono">
                                {row.result.entryId && (
                                  <div>
                                    Entry ID:{' '}
                                    <span className="text-foreground">
                                      {row.result.entryId}
                                    </span>
                                    {row.result.entryCreated && (
                                      <Badge
                                        variant="outline"
                                        className="ml-2 text-[9px] text-emerald-600"
                                      >
                                        mới tạo
                                      </Badge>
                                    )}
                                  </div>
                                )}
                                {row.result.senseId && (
                                  <div>
                                    Sense ID:{' '}
                                    <span className="text-foreground">
                                      {row.result.senseId}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}

                            {row.diagnostics && row.diagnostics.length > 0 && (
                              <div className="space-y-1 mt-1">
                                {row.diagnostics.map((diag, i) => (
                                  <div
                                    key={i}
                                    className={`text-[11px] flex items-center gap-1 font-medium ${
                                      diag.severity === 'ERROR'
                                        ? 'text-destructive'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {diag.severity === 'ERROR' ? (
                                      <XCircle className="size-3 shrink-0 text-destructive" />
                                    ) : (
                                      <AlertTriangle className="size-3 shrink-0 text-amber-600" />
                                    )}
                                    <span>
                                      {diag.field && (
                                        <code className="font-mono text-[10px] mr-1 text-muted-foreground">
                                          [{diag.field}]
                                        </code>
                                      )}
                                      <code className="font-mono">
                                        [{diag.code}]
                                      </code>{' '}
                                      {diag.message}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="p-3 text-right">
                            {row.status === 'FAILED' && row.retryable && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] font-medium"
                                disabled={retryingRowId === row.id}
                                onClick={() => handleRetryRow(row.id)}
                              >
                                {retryingRowId === row.id ? (
                                  <RefreshCw className="size-3 animate-spin" />
                                ) : (
                                  <span>Thử lại</span>
                                )}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

          {/* Action Links */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
            <Button
              className={`${secondaryButton} gap-2`}
              onClick={handleReset}
            >
              <RotateCcw className="size-4" />
              <span>Nhập lô từ vựng khác</span>
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {batchView?.batchId && (
                <Link
                  className={`${secondaryButton} gap-2`}
                  href={`/admin/content/batches/${encodeURIComponent(batchView.batchId)}`}
                >
                  <Layers className="size-4 text-primary" />
                  <span>Chi tiết đợt & Xử lý lỗi</span>
                </Link>
              )}
              {batchView?.topicId && (
                <Link
                  className={`${primaryButton} gap-2`}
                  href={`/admin/content/topics/${batchView.topicId}`}
                >
                  <span>Mở chủ đề trong Content Studio</span>
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Source Data Viewer & Editor Dialog */}
      <Dialog open={isSourceDialogOpen} onOpenChange={setIsSourceDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-w-4xl w-full p-6 space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">
              {fileName
                ? `Xem & Chỉnh sửa: ${fileName}`
                : `Xem & Chỉnh sửa dữ liệu nguồn (${format})`}
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted mt-1">
              Xem toàn bộ nội dung tệp hoặc chỉnh sửa trực tiếp. Bấm &quot;Lưu
              thay đổi&quot; để cập nhật dữ liệu nguồn trước khi kiểm tra xem
              trước.
            </DialogDescription>
          </DialogHeader>

          {/* Toolbar inside dialog */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs">
            <div className="flex items-center gap-2 font-mono text-[11px] text-text-muted">
              <Badge
                variant="outline"
                className="font-bold text-[10px] uppercase text-primary border-primary/30"
              >
                {format}
              </Badge>
              <span>{dialogDraftText.length.toLocaleString()} ký tự</span>
              <span>•</span>
              <span>
                ~
                {dialogDraftText
                  ? dialogDraftText.split('\n').length.toLocaleString()
                  : 0}{' '}
                dòng
              </span>
              <span>•</span>
              <span>{formatBytes(new Blob([dialogDraftText]).size)}</span>
            </div>

            <div className="flex items-center gap-2">
              {format === 'JSON' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs px-2 gap-1"
                  onClick={handlePrettifyJson}
                >
                  <Sparkles className="size-3 text-amber-500" />
                  <span>Định dạng JSON</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs px-2 gap-1"
                onClick={handleCopyContent}
              >
                {isCopied ? (
                  <>
                    <Check className="size-3 text-emerald-600" />
                    <span className="text-emerald-600 font-medium">
                      Đã sao chép
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Sao chép</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs px-2 text-text-muted hover:text-destructive"
                onClick={() => {
                  setDialogDraftText('');
                  setJsonFormatError(null);
                }}
              >
                <span>Xóa nội dung</span>
              </Button>
            </div>
          </div>

          {/* Format Error Notice */}
          {jsonFormatError && (
            <Alert className="border-destructive/40 bg-destructive/10 text-destructive text-xs py-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>{jsonFormatError}</span>
              </div>
            </Alert>
          )}

          {/* Editor in Dialog */}
          <div className="space-y-1">
            <textarea
              style={{ fieldSizing: 'fixed' }}
              className="font-mono text-xs leading-relaxed h-[52vh] max-h-[52vh] w-full rounded-xl border border-input bg-surface p-3.5 focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none overflow-y-auto [field-sizing:fixed]"
              placeholder={
                format === 'CSV'
                  ? 'headword,meaningVi,cefrLevel,ipa,partOfSpeech\napple,quả táo,A1,/ˈæp.əl/,noun\nbanana,quả chuối,A1,/bəˈnæn.ə/,noun'
                  : '[\n  {\n    "headword": "apple",\n    "meaningVi": "quả táo",\n    "cefrLevel": "A1"\n  }\n]'
              }
              value={dialogDraftText}
              onChange={(e) => {
                setDialogDraftText(e.target.value);
                if (jsonFormatError) setJsonFormatError(null);
              }}
            />
          </div>

          <DialogFooter className="mt-4 -mx-6 -mb-6 px-6 py-4 bg-muted/40 border-t border-border/60 rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-3 sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-text-muted hidden sm:flex">
              <Info className="size-3.5 text-primary shrink-0" />
              <span>
                Nhấn &quot;Lưu thay đổi&quot; để áp dụng dữ liệu nguồn trước khi
                kiểm tra xem trước.
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                className="h-11 min-w-[120px] gap-2 text-sm font-semibold flex-1 sm:flex-none"
                onClick={() => {
                  setIsSourceDialogOpen(false);
                  setJsonFormatError(null);
                }}
              >
                <X className="size-4" />
                <span>Hủy bỏ</span>
              </Button>

              <Button
                type="button"
                className={`${primaryButton} h-11 min-w-[140px] gap-2 text-sm font-semibold flex-1 sm:flex-none`}
                onClick={handleSaveDialogDraft}
              >
                <Check className="size-4" />
                <span>Lưu thay đổi</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminErrorDisplay({
  error,
  onReturnToPreview,
  onFocusControl,
}: {
  error: unknown;
  onReturnToPreview?: () => void;
  onFocusControl?: (id: string) => void;
}) {
  const formatted = translateAdminError(error);

  return (
    <Alert
      role="alert"
      aria-live="polite"
      className="border-destructive/40 bg-destructive/10 text-destructive rounded-xl p-4 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="size-5 shrink-0 mt-0.5 text-destructive" />
        <div className="text-xs space-y-2 flex-1">
          <div>
            <h4 className="font-bold text-sm text-destructive">
              {formatted.title}
            </h4>
            <p className="text-destructive/90 mt-0.5">{formatted.summary}</p>
          </div>

          {formatted.reasons.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-destructive/20">
              <span className="font-semibold text-[11px] uppercase tracking-wider text-destructive/80">
                Chi tiết lỗi phát hiện ({formatted.reasons.length}):
              </span>
              <ul className="space-y-1 pl-0">
                {formatted.reasons.map((reason, i) => {
                  const isDecisionLimit =
                    reason.includes('giới hạn') ||
                    reason.includes('100 dòng') ||
                    reason.includes('quyết định') ||
                    Boolean(formatted.fieldErrors['decisions']);
                  const isRightsError =
                    reason.includes('bản quyền') ||
                    reason.includes('tự biên soạn') ||
                    Boolean(formatted.fieldErrors['confirmSourceRights']);
                  const isCefrError =
                    reason.includes('CEFR') ||
                    Boolean(formatted.fieldErrors['confirmCefr']);

                  return (
                    <li
                      key={i}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 py-1.5 px-2.5 rounded-lg bg-destructive/10 text-destructive text-xs"
                    >
                      <span className="leading-relaxed font-medium">
                        • {reason}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                        {onReturnToPreview && isDecisionLimit && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] border-destructive/40 text-destructive hover:bg-destructive/15 gap-1"
                            onClick={onReturnToPreview}
                          >
                            <ArrowLeft className="size-3" />
                            <span>Quay lại Xem trước</span>
                          </Button>
                        )}
                        {onFocusControl && isRightsError && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] border-destructive/40 text-destructive hover:bg-destructive/15 gap-1"
                            onClick={() =>
                              onFocusControl('confirm-source-rights-checkbox')
                            }
                          >
                            <span>Đến ô cam kết</span>
                          </Button>
                        )}
                        {onFocusControl && isCefrError && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] border-destructive/40 text-destructive hover:bg-destructive/15 gap-1"
                            onClick={() =>
                              onFocusControl('confirm-cefr-checkbox')
                            }
                          >
                            <span>Đến ô CEFR</span>
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {formatted.nextActions.length > 0 && (
            <div className="pt-1 text-[11px] text-destructive/80 space-y-0.5">
              <span className="font-semibold uppercase tracking-wider text-[10px]">
                Hướng dẫn xử lý:
              </span>
              <ul className="list-disc pl-4 space-y-0.5">
                {formatted.nextActions.map((action, i) => (
                  <li key={i}>{action}</li>
                ))}
              </ul>
            </div>
          )}

          {formatted.technicalDetails &&
            (formatted.technicalDetails.code ||
              formatted.technicalDetails.requestId ||
              formatted.technicalDetails.status !== undefined) && (
              <div className="pt-1.5 border-t border-destructive/15 flex flex-wrap items-center gap-2 text-[10px] text-destructive/70 font-mono">
                {formatted.technicalDetails.code && (
                  <span>Mã lỗi: {formatted.technicalDetails.code}</span>
                )}
                {formatted.technicalDetails.status !== undefined && (
                  <span>HTTP: {formatted.technicalDetails.status}</span>
                )}
                {formatted.technicalDetails.requestId && (
                  <span>
                    Request ID: {formatted.technicalDetails.requestId}
                  </span>
                )}
              </div>
            )}
        </div>
      </div>
    </Alert>
  );
}

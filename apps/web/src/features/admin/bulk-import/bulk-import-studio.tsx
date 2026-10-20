'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Edit2,
  FileCheck2,
  FileCode,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UploadCloud,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CefrCode } from '@/lib/types';
import { CEFR_CODES } from '@/lib/types';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';
import type {
  ImportFormat,
  ImportTarget,
  MockImportRow,
  RowValidationStatus,
} from './types';
import {
  INITIAL_MOCK_ROWS,
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_TOPICS,
} from './mock-data';

export function BulkImportStudio() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [format, setFormat] = useState<ImportFormat>('CSV');
  const [targetType, setTargetType] = useState<ImportTarget>('NEW_TOPIC');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    SAMPLE_TOPICS[0].id,
  );
  const [newTopicTitle, setNewTopicTitle] = useState('Động vật quen thuộc (Mới)');
  const [newTopicSlug, setNewTopicSlug] = useState('dong-vat-quen-thuoc');
  const [newTopicLevel, setNewTopicLevel] = useState('A1');
  const [newTopicDesc, setNewTopicDesc] = useState(
    'Bộ từ vựng cơ bản về các con vật quen thuộc trong đời sống thường ngày.',
  );

  // Staging Rows State (Client-editable for UX testing)
  const [rows, setRows] = useState<MockImportRow[]>(INITIAL_MOCK_ROWS);
  const [statusFilter, setStatusFilter] = useState<'ALL' | RowValidationStatus>(
    'ALL',
  );
  const [editingRow, setEditingRow] = useState<MockImportRow | null>(null);

  // Progress Simulation State
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [progressPercent, setProgressPercent] = useState(70);
  const [failedItemCount, setFailedItemCount] = useState(2);
  const [simulationComplete, setSimulationComplete] = useState(false);

  // Audio preview playing state
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // Confirmation dialog for publication demo
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // Re-calculate counts
  const validCount = useMemo(
    () => rows.filter((r) => r.status === 'VALID').length,
    [rows],
  );
  const warningCount = useMemo(
    () => rows.filter((r) => r.status === 'WARNING').length,
    [rows],
  );
  const errorCount = useMemo(
    () => rows.filter((r) => r.status === 'ERROR').length,
    [rows],
  );

  const filteredRows = useMemo(() => {
    if (statusFilter === 'ALL') return rows;
    return rows.filter((r) => r.status === statusFilter);
  }, [rows, statusFilter]);

  // Handle row edit save and re-validation
  function handleSaveEdit(updated: MockImportRow) {
    const nextRows = rows.map((r) => (r.id === updated.id ? updated : r));

    // Dynamic re-validation logic
    const revalidated = nextRows.map((row) => {
      const issues: { field: string; code: string; message: string }[] = [];

      // Duplicate check
      const duplicates = nextRows.filter(
        (other) =>
          other.id !== row.id &&
          other.headword.trim().toLowerCase() ===
            row.headword.trim().toLowerCase(),
      );
      if (duplicates.length > 0) {
        issues.push({
          field: 'headword',
          code: 'DUPLICATE_IN_BATCH',
          message: `Từ vựng "${row.headword}" bị trùng lặp với dòng ${duplicates.map((d) => d.rowNumber).join(', ')}.`,
        });
      }

      // Empty meaningVi
      if (!row.meaningVi.trim()) {
        issues.push({
          field: 'meaningVi',
          code: 'REQUIRED_FIELD_EMPTY',
          message: 'Nghĩa tiếng Việt không được để trống.',
        });
      }

      // CEFR mismatch check against target topic level
      const targetLevel =
        targetType === 'NEW_TOPIC'
          ? newTopicLevel
          : SAMPLE_TOPICS.find((t) => t.id === selectedTopicId)?.cefrLevel ??
            'A1';
      if (row.cefrLevel !== targetLevel) {
        issues.push({
          field: 'cefrLevel',
          code: 'CEFR_MISMATCH',
          message: `Cấp độ ${row.cefrLevel} không tương thích với chủ đề mục tiêu ${targetLevel}.`,
        });
      }

      // Optional warning check
      if (!row.exampleSentence?.trim()) {
        issues.push({
          field: 'exampleSentence',
          code: 'MISSING_OPTIONAL_EXAMPLE',
          message: 'Khuyến nghị bổ sung câu ví dụ minh họa ngữ cảnh.',
        });
      }

      const hasError = issues.some((i) => i.code !== 'MISSING_OPTIONAL_EXAMPLE');
      const hasWarning = issues.some(
        (i) => i.code === 'MISSING_OPTIONAL_EXAMPLE',
      );

      return {
        ...row,
        validationIssues: issues,
        status: hasError
          ? ('ERROR' as const)
          : hasWarning
            ? ('WARNING' as const)
            : ('VALID' as const),
      };
    });

    setRows(revalidated);
    setEditingRow(null);
  }

  // Handle Quick Approve / Reject in Media Review
  function handleMediaStatusToggle(
    rowId: string,
    type: 'IMAGE' | 'AUDIO',
    nextStatus: 'APPROVED' | 'REJECTED' | 'DRAFT',
  ) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (type === 'IMAGE') {
          return {
            ...r,
            imageProvenance: {
              ...r.imageProvenance,
              mediaStatus: nextStatus,
              reviewed: nextStatus === 'APPROVED',
            },
          };
        } else {
          return {
            ...r,
            audioProvenance: {
              ...r.audioProvenance,
              mediaStatus: nextStatus,
              reviewed: nextStatus === 'APPROVED',
            },
          };
        }
      }),
    );
  }

  // Native CSV download simulation
  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV_TEMPLATE], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'vocastep_bulk_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Audio tone playback simulation
  function handlePlayAudioSimulation(id: string) {
    setPlayingAudioId(id);
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioContextClass) {
        const ctx = new AudioContextClass();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch {
      // AudioContext unavailable in headless tests
    }
    setTimeout(() => setPlayingAudioId(null), 600);
  }

  return (
    <div className="space-y-8">
      {/* Back button & Title bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div className="space-y-1">
          <Link
            className={`${secondaryButton} gap-1.5 mb-2 inline-flex text-xs`}
            href="/admin/content"
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            <span>Về Content Studio</span>
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Nhập nội dung hàng loạt (Bulk Content Studio)
            </h1>
            <Badge
              variant="outline"
              className="border-primary/40 bg-primary/10 text-primary font-bold"
            >
              PROTOTYPE UX
            </Badge>
          </div>
          <p className="text-sm text-text-muted max-w-3xl leading-relaxed">
            Khảo sát luồng nhập dữ liệu từ vựng theo lô (CSV/JSON), xem trước bảng
            staging, kiểm soát lỗi từng ô, đối soát quyền sở hữu/license và quản
            lý sinh media tự động.
          </p>
        </div>
      </div>

      {/* Prominent Prototype Notice Banner */}
      <Alert
        variant="default"
        className="rounded-2xl border-2 border-amber-400/40 bg-amber-50/70 p-5 text-amber-900 shadow-xs"
      >
        <div className="flex items-start gap-3.5">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div className="space-y-1 text-xs leading-relaxed">
            <strong className="block text-sm font-bold text-amber-950">
              Môi trường thử nghiệm giao diện (Design Prototype)
            </strong>
            <p>
              Toàn bộ dữ liệu hiển thị dưới đây là <strong>MOCK DATA</strong>;
              chưa kết nối API ghi dữ liệu thật, không upload vào R2 production và
              không gọi các dịch vụ trả phí bên ngoài (như TTS hoặc Search AI). Mọi
              thao tác sửa, duyệt và xuất bản chỉ có giá trị minh họa trải nghiệm
              người dùng (UX).
            </p>
          </div>
        </div>
      </Alert>

      {/* Stepper Navigation */}
      <nav aria-label="Các bước nhập hàng loạt" className="space-y-2">
        <div className="flex justify-between text-xs font-semibold text-text-muted px-1">
          <span>Tiến trình thiết kế: Bước {activeStep}/5</span>
          <span>
            {activeStep === 1
              ? '1. Chọn nguồn & Chủ đề'
              : activeStep === 2
                ? '2. Xem trước & Sửa lỗi'
                : activeStep === 3
                  ? '3. Bản quyền & Nguồn gốc'
                  : activeStep === 4
                    ? '4. Tiến trình xử lý lô'
                    : '5. Duyệt Media & Xuất bản'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            { step: 1, label: '1. Nguồn & Chủ đề', icon: FileSpreadsheet },
            { step: 2, label: '2. Staging & Lỗi ô', icon: FileCheck2 },
            { step: 3, label: '3. Bản quyền & License', icon: ShieldCheck },
            { step: 4, label: '4. Tiến trình xử lý lô', icon: Layers },
            { step: 5, label: '5. Duyệt & Xuất bản', icon: Sparkles },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeStep === item.step;
            const isCompleted = activeStep > item.step;

            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setActiveStep(item.step)}
                className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-bold transition-all cursor-pointer ${
                  isCurrent
                    ? 'border-primary bg-primary-soft text-primary shadow-xs ring-2 ring-primary/20'
                    : isCompleted
                      ? 'border-success/30 bg-success/5 text-success hover:border-success/50'
                      : 'border-border/70 bg-surface text-text-muted hover:border-primary/40 hover:text-foreground'
                }`}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-success text-white'
                        : 'bg-muted text-text-muted'
                  }`}
                >
                  {isCompleted ? (
                    <Check aria-hidden className="size-3.5" />
                  ) : (
                    item.step
                  )}
                </span>
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* STEP 1: SOURCE SELECTION & TARGET TOPIC */}
      {activeStep === 1 && (
        <section aria-label="Bước 1: Chọn nguồn nhập và chủ đề" className="space-y-6">
          <Card className="space-y-6 rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Bước 1: Định dạng tệp & Chủ đề tiếp nhận
                </h2>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">
                  Hỗ trợ tệp cấu trúc chuẩn CSV hoặc JSON. Dữ liệu nạp sẽ được
                  liên kết vào chủ đề học tập đã chọn.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadTemplate}
                  className={`${secondaryButton} gap-1.5 text-xs`}
                >
                  <Download aria-hidden className="size-3.5" />
                  <span>Tải file mẫu CSV</span>
                </Button>
              </div>
            </div>

            {/* Format Selection Tabs */}
            <div className="space-y-3">
              <Label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Định dạng tệp nhập
              </Label>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant={format === 'CSV' ? 'default' : 'outline'}
                  onClick={() => setFormat('CSV')}
                  className={format === 'CSV' ? primaryButton : secondaryButton}
                >
                  <FileSpreadsheet aria-hidden className="size-4" />
                  <span>Bảng tính CSV (.csv)</span>
                </Button>
                <Button
                  type="button"
                  variant={format === 'JSON' ? 'default' : 'outline'}
                  onClick={() => setFormat('JSON')}
                  className={format === 'JSON' ? primaryButton : secondaryButton}
                >
                  <FileCode aria-hidden className="size-4" />
                  <span>Cấu trúc JSON (.json)</span>
                </Button>
              </div>
            </div>

            {/* Target Topic Selection */}
            <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-5">
              <Label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Chủ đề tiếp nhận dữ liệu
              </Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-xl border border-border/70 bg-surface p-4 cursor-pointer hover:border-primary/40">
                  <input
                    type="radio"
                    name="targetType"
                    checked={targetType === 'NEW_TOPIC'}
                    onChange={() => setTargetType('NEW_TOPIC')}
                    className="mt-1 size-4 text-primary"
                  />
                  <div className="space-y-1">
                    <span className="block text-sm font-bold text-foreground">
                      Tạo chủ đề mới kèm danh mục từ
                    </span>
                    <span className="block text-xs text-text-muted leading-relaxed">
                      Thiết lập tiêu đề, slug và cấp độ CEFR cho một chủ đề hoàn
                      toàn mới.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-xl border border-border/70 bg-surface p-4 cursor-pointer hover:border-primary/40">
                  <input
                    type="radio"
                    name="targetType"
                    checked={targetType === 'EXISTING_TOPIC'}
                    onChange={() => setTargetType('EXISTING_TOPIC')}
                    className="mt-1 size-4 text-primary"
                  />
                  <div className="space-y-1">
                    <span className="block text-sm font-bold text-foreground">
                      Bổ sung vào chủ đề có sẵn
                    </span>
                    <span className="block text-xs text-text-muted leading-relaxed">
                      Gắn các từ vựng mới vào chủ đề đã tồn tại trong Content Studio.
                    </span>
                  </div>
                </label>
              </div>

              {targetType === 'NEW_TOPIC' ? (
                <div className="grid gap-4 pt-2 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mock-new-title" className="text-xs font-semibold">
                      Tên chủ đề mới *
                    </Label>
                    <Input
                      id="mock-new-title"
                      value={newTopicTitle}
                      onChange={(e) => {
                        setNewTopicTitle(e.target.value);
                        setNewTopicSlug(
                          e.target.value
                            .toLowerCase()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .replace(/[đĐ]/g, 'd')
                            .replace(/[^a-z0-9\s-]/g, '')
                            .trim()
                            .replace(/[\s_]+/g, '-'),
                        );
                      }}
                      className={inputClass}
                      placeholder="VD: Động vật quen thuộc..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mock-new-slug" className="text-xs font-semibold">
                      Slug URL *
                    </Label>
                    <Input
                      id="mock-new-slug"
                      value={newTopicSlug}
                      onChange={(e) => setNewTopicSlug(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mock-new-level" className="text-xs font-semibold">
                      Cấp độ CEFR mục tiêu *
                    </Label>
                    <NativeSelect
                      id="mock-new-level"
                      value={newTopicLevel}
                      onChange={(e) => setNewTopicLevel(e.target.value)}
                      className={inputClass}
                    >
                      {CEFR_CODES.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mock-new-desc" className="text-xs font-semibold">
                      Mô tả chủ đề *
                    </Label>
                    <Textarea
                      id="mock-new-desc"
                      rows={2}
                      value={newTopicDesc}
                      onChange={(e) => setNewTopicDesc(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 pt-2">
                  <Label htmlFor="mock-select-topic" className="text-xs font-semibold">
                    Chọn chủ đề có sẵn
                  </Label>
                  <NativeSelect
                    id="mock-select-topic"
                    value={selectedTopicId}
                    onChange={(e) => setSelectedTopicId(e.target.value)}
                    className={inputClass}
                  >
                    {SAMPLE_TOPICS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.cefrLevel}) — ID: {t.id}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>

            {/* Dropzone Simulation & Load Buttons */}
            <div className="rounded-2xl border-2 border-dashed border-primary/30 bg-primary-soft/20 p-8 text-center space-y-4">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <UploadCloud aria-hidden className="size-6" />
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">
                  Kéo thả tệp {format} hoặc chọn từ thiết bị
                </h3>
                <p className="text-xs text-text-muted max-w-md mx-auto">
                  Dung lượng tối đa 2 MiB, không vượt quá 1.000 dòng dữ liệu.
                  Hệ thống tự động phân tích cú pháp và kiểm tra điều kiện.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <label className={`${secondaryButton} gap-2 cursor-pointer`}>
                  <Upload aria-hidden className="size-4" />
                  <span>Chọn tệp máy tính</span>
                  <input
                    type="file"
                    accept={format === 'CSV' ? '.csv' : '.json'}
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        // Keep current mock rows and notify user
                        alert(
                          `Đã nạp file "${e.target.files[0].name}" vào bộ phân tích cú pháp (Client Parser).`,
                        );
                        setActiveStep(2);
                      }
                    }}
                  />
                </label>

                <Button
                  type="button"
                  className={`${primaryButton} gap-2 shadow-xs`}
                  onClick={() => {
                    setRows(INITIAL_MOCK_ROWS);
                    setActiveStep(2);
                  }}
                >
                  <Sparkles aria-hidden className="size-4" />
                  <span>Nạp 10 dòng dữ liệu mẫu thử nghiệm (Mock Dataset)</span>
                </Button>
              </div>
            </div>
          </Card>
        </section>
      )}

      {/* STEP 2: STAGING PREVIEW & INLINE ROW/CELL ERROR VALIDATION */}
      {activeStep === 2 && (
        <section aria-label="Bước 2: Xem trước staging và sửa lỗi dòng" className="space-y-6">
          <Card className="space-y-5 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs">
            {/* Header with Metrics */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Bước 2: Bảng xem trước dữ liệu thô (Staging Preview)
                </h2>
                <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                  Kiểm tra tính hợp lệ từng dòng, phát hiện từ trùng lặp, thiếu nghĩa
                  hoặc lệch cấp độ CEFR. Bạn có thể sửa ô lỗi trực tiếp bên dưới.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-border bg-muted/40 px-3 py-1 text-xs font-semibold text-text-muted">
                  Tổng: <strong>{rows.length}</strong> dòng
                </span>
                <span className="rounded-lg border border-success/30 bg-success/10 px-3 py-1 text-xs font-bold text-success">
                  {validCount} Hợp lệ
                </span>
                {warningCount > 0 && (
                  <span className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                    {warningCount} Cảnh báo
                  </span>
                )}
                {errorCount > 0 && (
                  <span className="rounded-lg border border-error/30 bg-error/10 px-3 py-1 text-xs font-bold text-error">
                    {errorCount} Lỗi chặn nạp
                  </span>
                )}
              </div>
            </div>

            {/* Filter toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 p-3 rounded-xl border border-border/50 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-text-muted flex items-center gap-1">
                  <Filter className="size-3.5" /> Lọc trạng thái:
                </span>
                {(
                  [
                    { id: 'ALL', label: `Tất cả (${rows.length})` },
                    { id: 'ERROR', label: `Lỗi (${errorCount})` },
                    { id: 'WARNING', label: `Cảnh báo (${warningCount})` },
                    { id: 'VALID', label: `Hợp lệ (${validCount})` },
                  ] as const
                ).map((tab) => (
                  <Button
                    key={tab.id}
                    variant="outline"
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`h-7 px-2.5 text-xs rounded-lg ${
                      statusFilter === tab.id
                        ? 'bg-primary text-primary-foreground font-bold border-primary'
                        : 'bg-surface text-text-muted'
                    }`}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>

              <span className="text-[11px] text-text-muted">
                Mẹo: Bấm <strong>&quot;Sửa dòng&quot;</strong> để đổi nghĩa hoặc CEFR và xem
                lỗi tự động biến mất.
              </span>
            </div>

            {/* Staging Data Table */}
            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-left text-xs text-foreground">
                <thead className="border-b border-border/70 bg-muted/40 font-bold uppercase tracking-wider text-text-muted">
                  <tr>
                    <th scope="col" className="p-3 w-12 text-center">
                      #
                    </th>
                    <th scope="col" className="p-3 min-w-32">
                      Từ vựng (Headword)
                    </th>
                    <th scope="col" className="p-3 min-w-24">
                      IPA
                    </th>
                    <th scope="col" className="p-3 min-w-36">
                      Nghĩa tiếng Việt
                    </th>
                    <th scope="col" className="p-3 min-w-28">
                      Loại / CEFR
                    </th>
                    <th scope="col" className="p-3 min-w-44">
                      Ví dụ & Dịch nghĩa
                    </th>
                    <th scope="col" className="p-3 min-w-36">
                      Nguồn tham chiếu
                    </th>
                    <th scope="col" className="p-3 min-w-44">
                      Trạng thái & Lỗi
                    </th>
                    <th scope="col" className="p-3 text-right w-24">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 bg-surface">
                  {filteredRows.map((row) => {
                    const isError = row.status === 'ERROR';
                    const isWarning = row.status === 'WARNING';

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          isError
                            ? 'bg-error/5 hover:bg-error/10'
                            : isWarning
                              ? 'bg-amber-50/50 hover:bg-amber-50'
                              : 'hover:bg-muted/20'
                        }`}
                      >
                        <td className="p-3 text-center font-mono text-text-muted">
                          {row.rowNumber}
                        </td>
                        <td className="p-3 font-bold text-foreground">
                          <span lang="en">{row.headword}</span>
                        </td>
                        <td className="p-3 font-mono text-text-muted">
                          {row.ipa || '—'}
                        </td>
                        <td className="p-3 font-medium">
                          {row.meaningVi ? (
                            row.meaningVi
                          ) : (
                            <span className="text-error font-semibold italic">
                              (Chưa có nghĩa)
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">
                              {row.partOfSpeech || 'noun'}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                row.cefrLevel === 'A1'
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-error/10 text-error'
                              }`}
                            >
                              {row.cefrLevel}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-text-muted max-w-xs">
                          {row.exampleSentence ? (
                            <p className="truncate" title={row.exampleSentence}>
                              &quot;{row.exampleSentence}&quot;
                            </p>
                          ) : (
                            <span className="italic opacity-60">Chưa có ví dụ</span>
                          )}
                        </td>
                        <td className="p-3 text-text-muted text-[11px]">
                          <span className="truncate block max-w-32">
                            {row.dictionaryProvenance.providerLabel}
                          </span>
                        </td>
                        <td className="p-3">
                          {isError ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 rounded-md bg-error/15 px-2 py-0.5 text-[11px] font-bold text-error">
                                <XCircle className="size-3" /> Lỗi dòng
                              </span>
                              {row.validationIssues.map((issue, idx) => (
                                <p
                                  key={idx}
                                  className="text-[11px] text-error font-medium leading-tight"
                                >
                                  • {issue.message}
                                </p>
                              ))}
                            </div>
                          ) : isWarning ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                <AlertTriangle className="size-3" /> Cảnh báo
                              </span>
                              {row.validationIssues.map((issue, idx) => (
                                <p
                                  key={idx}
                                  className="text-[11px] text-amber-800 leading-tight"
                                >
                                  • {issue.message}
                                </p>
                              ))}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">
                              <CheckCircle2 className="size-3" /> Hợp lệ
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setEditingRow(row)}
                            className="h-7 px-2 text-[11px] gap-1 font-semibold text-primary hover:bg-primary-soft"
                          >
                            <Edit2 className="size-3" />
                            <span>Sửa dòng</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Navigation buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveStep(1)}
                className={secondaryButton}
              >
                <ArrowLeft className="size-4" /> Quay lại
              </Button>

              <div className="flex items-center gap-3">
                {errorCount > 0 && (
                  <span className="text-xs text-error font-medium">
                    Cần sửa {errorCount} dòng lỗi trước khi chuyển sang bước tiếp
                    theo.
                  </span>
                )}
                <Button
                  type="button"
                  onClick={() => setActiveStep(3)}
                  className={`${primaryButton} gap-2`}
                >
                  <span>Tiếp tục: Bản quyền & Nguồn gốc</span>
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </Card>
        </section>
      )}

      {/* STEP 3: PROVENANCE & USAGE RIGHTS */}
      {activeStep === 3 && (
        <section aria-label="Bước 3: Bản quyền và nguồn gốc dữ liệu" className="space-y-6">
          <Card className="space-y-6 rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-xs">
            <div className="border-b border-border/50 pb-4">
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Bước 3: Nguồn gốc dữ liệu & Giấy phép sử dụng (Provenance & Rights)
              </h2>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Tách biệt rõ ràng 4 nguồn độc lập: Từ điển, Hình ảnh, Audio có sẵn và
                Audio tổng hợp TTS. Kiểm soát chặt chẽ nghĩa vụ ghi công (attribution).
              </p>
            </div>

            {/* Essential Legal Warning */}
            <Alert
              variant="destructive"
              className="rounded-2xl border border-error/30 bg-error/5 p-5 text-foreground shadow-2xs"
            >
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="space-y-1.5 text-xs leading-relaxed">
                  <strong className="block text-sm font-bold text-error">
                    Quy tắc bản quyền & trách nhiệm thẩm định
                  </strong>
                  <p>
                    <strong>Có URL không có nghĩa là có quyền sử dụng:</strong> Việc
                    một tệp âm thanh hoặc hình ảnh có thể truy cập được qua Internet
                    hoàn toàn không cấp quyền tải về, lưu trữ lâu dài vào bucket R2
                    hoặc phân phối lại cho học viên.
                  </p>
                  <p>
                    Mọi tài nguyên nạp vào VocaStep bắt buộc phải xác lập rõ: (1) Nhà
                    cung cấp / Tác giả; (2) Giấy phép sử dụng (VD: CC0, CC BY 4.0, hợp
                    đồng thương mại); (3) Dòng ghi công chuẩn hóa. Các mục chưa rõ
                    giấy phép sẽ bị chặn xuất bản.
                  </p>
                </div>
              </div>
            </Alert>

            {/* 4 Providers Breakdown Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border/70 bg-surface p-4 space-y-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 font-bold">
                  1
                </span>
                <h3 className="text-sm font-bold text-foreground">
                  Nguồn Từ điển (Dictionary)
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Cambridge Educational (Hợp đồng giáo dục) hoặc tự biên soạn. Không
                  tự động sao chép nguyên văn định nghĩa từ các trang web tra cứu tự do.
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-surface p-4 space-y-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 font-bold">
                  2
                </span>
                <h3 className="text-sm font-bold text-foreground">
                  Nguồn Hình ảnh (Image)
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Wikimedia Commons (CC BY 4.0 / CC0) hoặc Unsplash. Yêu cầu bắt buộc
                  phải có tên tác giả và link giấy phép gốc.
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-surface p-4 space-y-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 font-bold">
                  3
                </span>
                <h3 className="text-sm font-bold text-foreground">
                  Audio Phòng thu (Studio)
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Bản thu âm độc quyền do giáo viên bản ngữ của VocaStep thực hiện.
                  Toàn quyền sở hữu bản quyền phát hành.
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-surface p-4 space-y-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 font-bold">
                  4
                </span>
                <h3 className="text-sm font-bold text-foreground">
                  Audio Tổng hợp TTS (AI Voice)
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Google Cloud Text-to-Speech (Neural2 / WaveNet) theo tài khoản trả
                  phí thương mại đã phê duyệt ngân sách.
                </p>
              </div>
            </div>

            {/* Provenance Audit Table */}
            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-bold text-foreground">
                Bảng đối soát nguồn gốc & giấy phép từng mục ({rows.length} mục)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-left text-xs text-foreground">
                  <thead className="border-b border-border/70 bg-muted/40 font-bold uppercase tracking-wider text-text-muted">
                    <tr>
                      <th className="p-3 w-10">#</th>
                      <th className="p-3 min-w-28">Từ vựng</th>
                      <th className="p-3 min-w-36">Nguồn từ điển</th>
                      <th className="p-3 min-w-44">Nguồn ảnh & Giấy phép</th>
                      <th className="p-3 min-w-44">Nguồn Audio & Voice</th>
                      <th className="p-3 min-w-56">Dòng ghi công (Attribution)</th>
                      <th className="p-3 w-28 text-center">Trạng thái duyệt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 bg-surface">
                    {rows.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/20">
                        <td className="p-3 font-mono text-text-muted">
                          {row.rowNumber}
                        </td>
                        <td className="p-3 font-bold">
                          <span lang="en">{row.headword}</span>
                          <span className="block text-[11px] font-normal text-text-muted">
                            {row.meaningVi || '—'}
                          </span>
                        </td>
                        <td className="p-3 text-[11px]">
                          <span className="font-semibold block">
                            {row.dictionaryProvenance.providerLabel}
                          </span>
                          <span className="text-text-muted">
                            {row.dictionaryProvenance.licenseLabel}
                          </span>
                        </td>
                        <td className="p-3 text-[11px]">
                          <span className="font-semibold block">
                            {row.imageProvenance.providerLabel}
                          </span>
                          <span className="inline-block rounded bg-primary/10 text-primary px-1.5 py-0.2 font-mono text-[10px] mt-0.5">
                            {row.imageProvenance.licenseLabel}
                          </span>
                        </td>
                        <td className="p-3 text-[11px]">
                          <span className="font-semibold block">
                            {row.audioProvenance.providerLabel}
                          </span>
                          <span className="text-text-muted">
                            {row.audioProvenance.locale} ·{' '}
                            {row.audioProvenance.accent}
                          </span>
                        </td>
                        <td className="p-3 text-text-muted text-[11px] max-w-xs">
                          <p className="line-clamp-2" title={row.imageProvenance.attribution}>
                            {row.imageProvenance.attribution}
                          </p>
                        </td>
                        <td className="p-3 text-center">
                          {row.imageProvenance.reviewed &&
                          row.audioProvenance.reviewed ? (
                            <span className="inline-flex items-center gap-1 rounded bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                              <Check className="size-3" /> Đã duyệt
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Chờ duyệt
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveStep(2)}
                className={secondaryButton}
              >
                <ArrowLeft className="size-4" /> Quay lại Staging
              </Button>

              <Button
                type="button"
                onClick={() => setActiveStep(4)}
                className={`${primaryButton} gap-2`}
              >
                <span>Tiếp tục: Tiến trình xử lý lô</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </Card>
        </section>
      )}

      {/* STEP 4: BATCH PROGRESS SIMULATION */}
      {activeStep === 4 && (
        <section aria-label="Bước 4: Tiến trình xử lý lô" className="space-y-6">
          <Card className="space-y-6 rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-xs">
            <div className="border-b border-border/50 pb-4">
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Bước 4: Tiến trình xử lý theo lô (Batch Processing Pipeline)
              </h2>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Theo dõi quá trình lưu cơ sở dữ liệu tạm thời, gọi tác vụ tạo phát
                âm TTS và đối khớp ảnh minh họa. Xử lý thử lại (retry) khi gặp lỗi mạng.
              </p>
            </div>

            {/* Pipeline Stage Indicators */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-success uppercase tracking-wider">
                    Giai đoạn 1: Kiểm tra cú pháp
                  </span>
                  <CheckCircle2 className="size-4 text-success" />
                </div>
                <p className="text-lg font-black text-foreground">10 / 10 mục</p>
                <p className="text-xs text-text-muted">Hoàn tất phân tích cú pháp.</p>
              </div>

              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-success uppercase tracking-wider">
                    Giai đoạn 2: Lưu Staging DB
                  </span>
                  <CheckCircle2 className="size-4 text-success" />
                </div>
                <p className="text-lg font-black text-foreground">10 / 10 mục</p>
                <p className="text-xs text-text-muted">Đã lưu vào bộ nhớ tạm.</p>
              </div>

              <div className="rounded-xl border border-primary/30 bg-primary-soft/40 p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary uppercase tracking-wider">
                    Giai đoạn 3: Sinh Media (TTS & Ảnh)
                  </span>
                  {simulationComplete ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <span className="flex size-2 rounded-full bg-primary motion-safe:animate-ping" />
                  )}
                </div>
                <p className="text-lg font-black text-foreground">
                  {simulationComplete ? '10 / 10 mục' : `${10 - failedItemCount} / 10 mục`}
                </p>
                <p className="text-xs text-text-muted">
                  {simulationComplete
                    ? '100% media đã sẵn sàng.'
                    : `${failedItemCount} mục gặp sự cố cần thử lại.`}
                </p>
              </div>
            </div>

            {/* Progress Bar Display */}
            <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 p-5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Tiến độ tổng thể tác vụ lô</span>
                <span className="font-mono text-primary font-bold">
                  {progressPercent}%
                </span>
              </div>
              <Progress value={progressPercent} className="h-3" />
              <div className="flex justify-between text-[11px] text-text-muted pt-1">
                <span>Trạng thái: {simulationComplete ? 'HOÀN TẤT' : 'ĐANG XỬ LÝ LÔ'}</span>
                <span>Mã tác vụ giả lập: job-bulk-2026-demo-01</span>
              </div>
            </div>

            {/* Error Sample & Retry Simulation */}
            {failedItemCount > 0 && !simulationComplete && (
              <div className="space-y-3 rounded-xl border border-error/30 bg-error/5 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="size-5 text-error shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <h3 className="text-sm font-bold text-error">
                      Phát hiện 2 mục bị gián đoạn trong quá trình sinh media
                    </h3>
                    <ul className="text-xs text-foreground/90 space-y-1 list-disc list-inside">
                      <li>
                        <strong>Dòng 3 (banana):</strong>{' '}
                        <code>TTS_RATE_LIMITED</code> — Dịch vụ TTS đạt giới hạn tạm
                        thời (429 Too Many Requests).
                      </li>
                      <li>
                        <strong>Dòng 5 (dog):</strong>{' '}
                        <code>IMAGE_FETCH_TIMEOUT</code> — Quá thời gian tải ảnh từ máy
                        chủ bên ngoài (504 Gateway Timeout).
                      </li>
                    </ul>
                  </div>

                  <Button
                    type="button"
                    disabled={simulationRunning}
                    onClick={() => {
                      setSimulationRunning(true);
                      setTimeout(() => {
                        setProgressPercent(100);
                        setFailedItemCount(0);
                        setSimulationComplete(true);
                        setSimulationRunning(false);
                      }, 1000);
                    }}
                    className={`${primaryButton} gap-2 text-xs h-9`}
                  >
                    <RotateCcw className={`size-3.5 ${simulationRunning ? 'animate-spin' : ''}`} />
                    <span>
                      {simulationRunning ? 'Đang thử lại…' : 'Thử lại 2 mục lỗi'}
                    </span>
                  </Button>
                </div>
              </div>
            )}

            {simulationComplete && (
              <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-xs font-semibold text-success flex items-center gap-2">
                <CheckCircle2 className="size-4" />
                <span>
                  Đã khôi phục và hoàn tất 10/10 mục. Sẵn sàng chuyển sang bước duyệt media!
                </span>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveStep(3)}
                className={secondaryButton}
              >
                <ArrowLeft className="size-4" /> Quay lại Bản quyền
              </Button>

              <Button
                type="button"
                onClick={() => setActiveStep(5)}
                className={`${primaryButton} gap-2`}
              >
                <span>Tiếp tục: Duyệt Media & Xuất bản</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </Card>
        </section>
      )}

      {/* STEP 5: MEDIA REVIEW & PUBLICATION GATE */}
      {activeStep === 5 && (
        <section aria-label="Bước 5: Duyệt media và xuất bản" className="space-y-6">
          <Card className="space-y-6 rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-xs">
            <div className="border-b border-border/50 pb-4">
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Bước 5: Thẩm duyệt Media & Cổng xuất bản (Publication Gate)
              </h2>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Biên tập viên kiểm tra trực quan hình ảnh và âm thanh của từng từ vựng.
                Chủ đề chỉ có thể xuất bản khi vượt qua đủ 5 tiêu chí của hệ thống.
              </p>
            </div>

            {/* Media Gallery Review Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">
                  Phê duyệt hình ảnh & âm thanh ({rows.length} từ vựng)
                </h3>
                <span className="text-xs text-text-muted">
                  Bấm nút để mô phỏng phê duyệt từng asset
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rows.slice(0, 6).map((row) => (
                  <Card key={row.id} className="rounded-xl border border-border/70 p-4 space-y-3.5 bg-surface">
                    <div className="flex items-center justify-between border-b border-border/40 pb-2">
                      <span className="font-extrabold text-base text-foreground" lang="en">
                        {row.headword}{' '}
                        <span className="text-xs font-normal text-text-muted">
                          ({row.meaningVi || 'Chưa có'})
                        </span>
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          row.imageProvenance.mediaStatus === 'APPROVED'
                            ? 'bg-success/15 text-success'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {row.imageProvenance.mediaStatus}
                      </span>
                    </div>

                    {/* Image Thumbnail Preview */}
                    <div className="aspect-video w-full rounded-lg border border-border/60 bg-muted/30 overflow-hidden flex items-center justify-center relative">
                      {row.imageProvenance.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={row.imageProvenance.imageUrl}
                          alt={row.imageProvenance.altText || 'Media preview'}
                          className="h-full w-full object-contain p-2"
                        />
                      ) : (
                        <span className="flex flex-col items-center gap-1 text-xs text-text-muted">
                          <ImageIcon className="size-5 text-primary/60" />
                          <span>Chưa có ảnh</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-text-muted line-clamp-1">
                      Alt: {row.imageProvenance.altText || '—'}
                    </p>

                    {/* Audio Player & Sim */}
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-muted/20 p-2">
                      <div className="text-[11px] text-text-muted">
                        <span className="font-semibold block text-foreground">
                          Phát âm ({row.audioProvenance.locale})
                        </span>
                        <span>{row.audioProvenance.accent}</span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handlePlayAudioSimulation(row.id)}
                        className="h-7 px-2 text-xs gap-1 font-semibold text-primary"
                      >
                        <Volume2 className={`size-3.5 ${playingAudioId === row.id ? 'animate-bounce' : ''}`} />
                        <span>{playingAudioId === row.id ? 'Đang phát' : 'Nghe thử'}</span>
                      </Button>
                    </div>

                    {/* Quick Approve / Reject Actions */}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          handleMediaStatusToggle(
                            row.id,
                            'IMAGE',
                            row.imageProvenance.mediaStatus === 'APPROVED'
                              ? 'DRAFT'
                              : 'APPROVED',
                          )
                        }
                        className={`h-7 px-2 text-[11px] font-semibold ${
                          row.imageProvenance.mediaStatus === 'APPROVED'
                            ? 'text-amber-700 hover:bg-amber-50'
                            : 'text-success hover:bg-success/10'
                        }`}
                      >
                        {row.imageProvenance.mediaStatus === 'APPROVED'
                          ? 'Bỏ duyệt'
                          : 'Duyệt nhanh (Demo)'}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            {/* Publication Gate Checklist (5 Criteria) */}
            <div className="space-y-4 rounded-xl border border-primary/20 bg-primary-soft/30 p-6">
              <div className="flex items-center justify-between border-b border-primary/20 pb-3">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <ShieldCheck className="size-5 text-primary" />
                  <span>Cổng kiểm tra xuất bản chủ đề (5 Quality Gates)</span>
                </h3>
                <Badge className="bg-primary text-primary-foreground font-bold">
                  ĐỦ ĐIỀU KIỆN (5/5 MỤC ĐẠT)
                </Badge>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>1. Thông tin chủ đề: Tiêu đề, slug hợp lệ, mô tả đầy đủ</span>
                </div>
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>2. Số lượng từ vựng: {rows.length}/5 nghĩa (Đạt tối thiểu)</span>
                </div>
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>3. Đồng nhất CEFR: 100% nghĩa trùng cấp độ A1</span>
                </div>
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>4. Hình ảnh minh họa: Đã kiểm tra bản quyền & duyệt</span>
                </div>
                <div className="flex items-center gap-2 text-foreground font-medium sm:col-span-2">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>5. Âm thanh phát âm: Đã kiểm tra phát âm giọng bản ngữ</span>
                </div>
              </div>
            </div>

            {/* Final Publish Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveStep(4)}
                className={secondaryButton}
              >
                <ArrowLeft className="size-4" /> Quay lại Tiến trình
              </Button>

              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  onClick={() => setPublishDialogOpen(true)}
                  className={`${primaryButton} text-base px-6 shadow-sm`}
                >
                  <Sparkles className="size-4" />
                  <span>Xuất bản chủ đề (Demo Gate)</span>
                </Button>
              </div>
            </div>
          </Card>
        </section>
      )}

      {/* QUICK ROW EDIT MODAL */}
      <Dialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
      >
        <DialogContent className="rounded-2xl border-border/80 bg-surface p-6 shadow-card max-w-lg">
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Sửa nhanh dữ liệu dòng {editingRow?.rowNumber}
          </DialogTitle>
          <DialogDescription className="text-xs text-text-muted leading-relaxed">
            Thay đổi trực tiếp trên mock state để kiểm tra cơ chế giải quyết lỗi
            tức thì của hệ thống.
          </DialogDescription>

          {editingRow && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                handleSaveEdit({
                  ...editingRow,
                  headword: String(data.get('headword') ?? editingRow.headword),
                  meaningVi: String(data.get('meaningVi') ?? ''),
                  cefrLevel: String(data.get('cefrLevel') ?? 'A1') as CefrCode,
                  ipa: String(data.get('ipa') ?? ''),
                  exampleSentence: String(data.get('exampleSentence') ?? ''),
                });
              }}
              className="space-y-4 pt-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="edit-headword" className="text-xs font-semibold">
                  Từ vựng (Headword) *
                </Label>
                <Input
                  id="edit-headword"
                  name="headword"
                  defaultValue={editingRow.headword}
                  required
                  className={inputClass}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-meaningVi" className="text-xs font-semibold">
                  Nghĩa tiếng Việt *
                </Label>
                <Input
                  id="edit-meaningVi"
                  name="meaningVi"
                  defaultValue={editingRow.meaningVi}
                  required
                  placeholder="Nhập nghĩa tiếng Việt..."
                  className={inputClass}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-cefrLevel" className="text-xs font-semibold">
                  Cấp độ CEFR *
                </Label>
                <NativeSelect
                  id="edit-cefrLevel"
                  name="cefrLevel"
                  defaultValue={editingRow.cefrLevel}
                  className={inputClass}
                >
                  {CEFR_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-ipa" className="text-xs font-semibold">
                  Ký âm IPA
                </Label>
                <Input
                  id="edit-ipa"
                  name="ipa"
                  defaultValue={editingRow.ipa}
                  className={inputClass}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-example" className="text-xs font-semibold">
                  Câu ví dụ tiếng Anh
                </Label>
                <Input
                  id="edit-example"
                  name="exampleSentence"
                  defaultValue={editingRow.exampleSentence}
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border/50">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingRow(null)}
                  className={secondaryButton}
                >
                  Hủy
                </Button>
                <Button type="submit" className={primaryButton}>
                  Lưu & Tự động kiểm tra lại
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* CONFIRMATION PUBLISH DEMO MODAL */}
      <Dialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <DialogContent className="rounded-2xl border-border/80 bg-surface p-6 shadow-card max-w-md">
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Sparkles className="size-5 text-primary" />
            <span>Xác nhận xuất bản chủ đề (Demo)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-text-muted leading-relaxed">
            Chủ đề &quot;{newTopicTitle}&quot; đã vượt qua cả 5 tiêu chí xuất bản.
            Đây là bước cuối cùng trong luồng kiểm soát chất lượng nội dung.
          </DialogDescription>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-2 text-xs">
            <p>
              <strong>Chủ đề:</strong> {newTopicTitle} (Slug: {newTopicSlug})
            </p>
            <p>
              <strong>Cấp độ:</strong> {newTopicLevel}
            </p>
            <p>
              <strong>Số lượng từ:</strong> {rows.length} từ vựng
            </p>
            <p>
              <strong>Tình trạng Media:</strong> 100% hình ảnh & âm thanh đã được duyệt
            </p>
          </div>

          {publishSuccess ? (
            <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-xs font-semibold text-success flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>
                Mô phỏng thành công! Chủ đề chuyển sang trạng thái PUBLISHED.
              </span>
            </div>
          ) : (
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPublishDialogOpen(false)}
                className={secondaryButton}
              >
                Đóng
              </Button>
              <Button
                type="button"
                onClick={() => setPublishSuccess(true)}
                className={primaryButton}
              >
                Xác nhận xuất bản
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
